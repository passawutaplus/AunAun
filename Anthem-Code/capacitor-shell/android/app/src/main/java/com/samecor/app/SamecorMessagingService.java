package com.samecor.app;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.Rect;
import android.net.Uri;
import android.widget.RemoteViews;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.Person;
import androidx.core.app.RemoteInput;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.drawable.IconCompat;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Map;

/**
 * Draws SAMECOR pushes itself (app 1.3.0+), so Android shows what the iPhone shows:
 * the sender's photo as the large icon, the work's cover as a big picture, and a reply box on chat messages.
 *
 * send-push sends these as data-only FCM messages (data.title is set) to devices whose user agent has
 * "SamecorRichPush" (capacitor.config.json). Older app versions get ordinary FCM notifications instead.
 * Everything is still passed on to the Capacitor plugin so the page's listeners keep working.
 */
public class SamecorMessagingService extends MessagingService {

    static final String CHANNEL_CHAT = "samecor_chat";
    static final String CHANNEL_GENERAL = "samecor_general";
    static final String KEY_REPLY = "reply_text";
    static final String EXTRA_TAG = "samecor_tag";
    static final String EXTRA_TOKEN = "samecor_reply_token";
    static final String EXTRA_URL = "samecor_url";
    static final String EXTRA_SENDER = "samecor_sender";
    static final String EXTRA_BODY = "samecor_body";
    static final String EXTRA_MUTE = "samecor_mute";

    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        Map<String, String> data = message.getData();
        if (message.getNotification() == null && data.get("title") != null) {
            try {
                show(this, data);
            } catch (RuntimeException e) {
                // Never lose the push over a drawing problem: fall back to a plain notification.
                showPlain(this, data);
            }
        }
        super.onMessageReceived(message);
    }

    static int idFor(String tag) {
        return tag == null ? (int) System.currentTimeMillis() : tag.hashCode();
    }

    static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return;
        if (nm.getNotificationChannel(CHANNEL_CHAT) == null) {
            NotificationChannel chat = new NotificationChannel(CHANNEL_CHAT, "Chat", NotificationManager.IMPORTANCE_HIGH);
            chat.setDescription("ข้อความแชท");
            nm.createNotificationChannel(chat);
        }
        if (nm.getNotificationChannel(CHANNEL_GENERAL) == null) {
            NotificationChannel general = new NotificationChannel(
                CHANNEL_GENERAL,
                "Notifications",
                NotificationManager.IMPORTANCE_DEFAULT
            );
            general.setDescription("ถูกใจ คอมเมนต์ ผู้ติดตาม งานจ้าง และอื่นๆ");
            nm.createNotificationChannel(general);
        }
    }

    static PendingIntent openIntent(Context ctx, String url, int requestCode) {
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(url), ctx, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
            ctx,
            requestCode,
            open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static String urlOf(Map<String, String> data) {
        String url = data.get("url");
        return url != null && url.startsWith("https://samecor.com") ? url : "https://samecor.com/notifications";
    }

    private static void show(Context ctx, Map<String, String> data) {
        ensureChannels(ctx);
        String title = data.get("title");
        String body = data.get("body") == null ? "" : data.get("body");
        String tag = data.get("tag");
        String url = urlOf(data);
        boolean chat = "chat".equals(data.get("style"));
        int id = idFor(tag);

        Bitmap avatar = circle(download(data.get("icon"), 256));
        Bitmap picture = chat ? null : download(data.get("image"), 1024);
        // Weekly picks: strip of thumbnails in our own layout (collapsed shows only the strip).
        Bitmap strip = "picks".equals(data.get("style")) ? download(data.get("strip"), 1400) : null;

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, chat ? CHANNEL_CHAT : CHANNEL_GENERAL)
            .setSmallIcon(R.drawable.ic_stat_samecor)
            .setColor(ctx.getResources().getColor(R.color.colorAccent, ctx.getTheme()))
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setContentIntent(openIntent(ctx, url, id))
            .setPriority(chat ? NotificationCompat.PRIORITY_HIGH : NotificationCompat.PRIORITY_DEFAULT);
        if (avatar != null) b.setLargeIcon(avatar);
        // Unread count for launchers that show a number on the app icon.
        try {
            String badge = data.get("badge");
            if (badge != null) b.setNumber(Integer.parseInt(badge));
        } catch (NumberFormatException ignored) {
            // no number
        }

        if (chat) {
            Person.Builder sender = new Person.Builder().setName(title);
            if (avatar != null) sender.setIcon(IconCompat.createWithBitmap(avatar));
            Person me = new Person.Builder().setName("คุณ").build();
            b.setStyle(
                new NotificationCompat.MessagingStyle(me).addMessage(body, System.currentTimeMillis(), sender.build())
            );
            b.setCategory(NotificationCompat.CATEGORY_MESSAGE);
            String token = data.get("reply_token");
            if (token != null && !token.isEmpty()) {
                Intent reply = new Intent(ctx, NotificationReplyReceiver.class)
                    .putExtra(EXTRA_TAG, tag)
                    .putExtra(EXTRA_TOKEN, token)
                    .putExtra(EXTRA_URL, url)
                    .putExtra(EXTRA_SENDER, title)
                    .putExtra(EXTRA_BODY, body);
                // Mutable: Android writes the typed text into this intent.
                PendingIntent replyPending = PendingIntent.getBroadcast(
                    ctx,
                    id,
                    reply,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE
                );
                RemoteInput input = new RemoteInput.Builder(KEY_REPLY).setLabel("พิมพ์ข้อความ").build();
                b.addAction(
                    new NotificationCompat.Action.Builder(R.drawable.ic_stat_samecor, "ตอบกลับ", replyPending)
                        .addRemoteInput(input)
                        .setAllowGeneratedReplies(true)
                        .setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_REPLY)
                        .build()
                );
            }
            b.addAction(R.drawable.ic_stat_samecor, "เปิดแชท", openIntent(ctx, url, id + 1));
            if (token != null && !token.isEmpty()) {
                Intent mute = new Intent(ctx, NotificationReplyReceiver.class)
                    .putExtra(EXTRA_MUTE, true)
                    .putExtra(EXTRA_TAG, tag)
                    .putExtra(EXTRA_TOKEN, token)
                    .putExtra(EXTRA_URL, url);
                PendingIntent mutePending = PendingIntent.getBroadcast(
                    ctx,
                    id + 2,
                    mute,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                b.addAction(R.drawable.ic_stat_samecor, "ปิดแจ้งเตือนแชทนี้", mutePending);
            }
        } else if (strip != null) {
            RemoteViews small = new RemoteViews(ctx.getPackageName(), R.layout.notification_picks_collapsed);
            small.setImageViewBitmap(R.id.picks_strip, strip);
            RemoteViews big = new RemoteViews(ctx.getPackageName(), R.layout.notification_picks_expanded);
            big.setTextViewText(R.id.picks_title, title);
            big.setTextViewText(R.id.picks_text, body);
            big.setImageViewBitmap(R.id.picks_strip, strip);
            b.setStyle(new NotificationCompat.DecoratedCustomViewStyle())
                .setCustomContentView(small)
                .setCustomBigContentView(big);
        } else if (picture != null) {
            b.setStyle(
                new NotificationCompat.BigPictureStyle()
                    .bigPicture(picture)
                    .bigLargeIcon((Bitmap) null)
                    .setSummaryText(body)
            );
        } else {
            b.setStyle(new NotificationCompat.BigTextStyle().bigText(body));
        }

        notify(ctx, tag, id, b);
    }

    private static void showPlain(Context ctx, Map<String, String> data) {
        ensureChannels(ctx);
        String tag = data.get("tag");
        int id = idFor(tag);
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL_GENERAL)
            .setSmallIcon(R.drawable.ic_stat_samecor)
            .setContentTitle(data.get("title"))
            .setContentText(data.get("body"))
            .setAutoCancel(true)
            .setContentIntent(openIntent(ctx, urlOf(data), id));
        notify(ctx, tag, id, b);
    }

    static void notify(Context ctx, String tag, int id, NotificationCompat.Builder b) {
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            return;
        }
        try {
            NotificationManagerCompat.from(ctx).notify(tag, id, b.build());
        } catch (SecurityException e) {
            // Notifications switched off for the app: nothing to show.
        }
    }

    /** Small https download for icons and covers; null on any problem (the notification still shows). */
    private static Bitmap download(String url, int maxSide) {
        if (url == null || !url.startsWith("https://")) return null;
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(5000);
            c.setReadTimeout(7000);
            c.setInstanceFollowRedirects(true);
            if (c.getResponseCode() != 200) return null;
            try (InputStream in = c.getInputStream()) {
                Bitmap bmp = BitmapFactory.decodeStream(in);
                if (bmp == null) return null;
                int side = Math.max(bmp.getWidth(), bmp.getHeight());
                if (side <= maxSide) return bmp;
                float scale = (float) maxSide / side;
                return Bitmap.createScaledBitmap(
                    bmp,
                    Math.round(bmp.getWidth() * scale),
                    Math.round(bmp.getHeight() * scale),
                    true
                );
            }
        } catch (Exception e) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** Round crop, like profile photos everywhere else in the app. */
    private static Bitmap circle(Bitmap src) {
        if (src == null) return null;
        int size = Math.min(src.getWidth(), src.getHeight());
        Bitmap out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        canvas.drawCircle(size / 2f, size / 2f, size / 2f, paint);
        paint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_IN));
        int left = (src.getWidth() - size) / 2;
        int top = (src.getHeight() - size) / 2;
        canvas.drawBitmap(src, new Rect(left, top, left + size, top + size), new Rect(0, 0, size, size), paint);
        return out;
    }
}
