package com.samecor.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.RemoteInput;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/**
 * "ปิดแจ้งเตือนแชทนี้" (EXTRA_MUTE) sends { token, action: "mute" } instead and just clears the notification.
 *
 * "ตอบกลับ" typed into a chat notification. Posts { token, text } to the push-reply edge function, the same one
 * the iPhone app uses: the token in the push proves who is replying and to which chat, so no session is needed.
 */
public class NotificationReplyReceiver extends BroadcastReceiver {

    private static final String ENDPOINT = "https://zkflkpbmbozrchqncpzi.supabase.co/functions/v1/push-reply";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent.getBooleanExtra(SamecorMessagingService.EXTRA_MUTE, false)) {
            mute(context.getApplicationContext(), intent);
            return;
        }
        Bundle results = RemoteInput.getResultsFromIntent(intent);
        CharSequence typed = results == null ? null : results.getCharSequence(SamecorMessagingService.KEY_REPLY);
        String text = typed == null ? "" : typed.toString().trim();
        String tag = intent.getStringExtra(SamecorMessagingService.EXTRA_TAG);
        String token = intent.getStringExtra(SamecorMessagingService.EXTRA_TOKEN);
        String url = intent.getStringExtra(SamecorMessagingService.EXTRA_URL);
        if (text.isEmpty() || token == null || url == null) return;

        Context app = context.getApplicationContext();
        PendingResult pending = goAsync();
        new Thread(() -> {
            try {
                boolean ok = send(token, text);
                int id = SamecorMessagingService.idFor(tag);
                if (ok) {
                    NotificationManagerCompat.from(app).cancel(tag, id);
                } else {
                    SamecorMessagingService.ensureChannels(app);
                    NotificationCompat.Builder b = new NotificationCompat.Builder(app, SamecorMessagingService.CHANNEL_CHAT)
                        .setSmallIcon(R.drawable.ic_stat_samecor)
                        .setContentTitle("ส่งข้อความไม่สำเร็จ")
                        .setContentText("แตะเพื่อเปิดแชทแล้วลองอีกครั้ง")
                        .setAutoCancel(true)
                        .setOnlyAlertOnce(true)
                        .setContentIntent(SamecorMessagingService.openIntent(app, url, id));
                    SamecorMessagingService.notify(app, tag, id, b);
                }
            } finally {
                pending.finish();
            }
        }).start();
    }

    private void mute(Context app, Intent intent) {
        String tag = intent.getStringExtra(SamecorMessagingService.EXTRA_TAG);
        String token = intent.getStringExtra(SamecorMessagingService.EXTRA_TOKEN);
        NotificationManagerCompat.from(app).cancel(tag, SamecorMessagingService.idFor(tag));
        if (token == null) return;
        PendingResult pending = goAsync();
        new Thread(() -> {
            try {
                post(new JSONObject().put("token", token).put("action", "mute"));
            } catch (Exception ignored) {
                // Best effort: the chat page has the same switch.
            } finally {
                pending.finish();
            }
        }).start();
    }

    private static boolean send(String token, String text) {
        try {
            return post(new JSONObject().put("token", token).put("text", text));
        } catch (Exception e) {
            return false;
        }
    }

    private static boolean post(JSONObject body) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(ENDPOINT).openConnection();
            c.setRequestMethod("POST");
            c.setConnectTimeout(8000);
            c.setReadTimeout(8000);
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            try (OutputStream out = c.getOutputStream()) {
                out.write(body.toString().getBytes(StandardCharsets.UTF_8));
            }
            return c.getResponseCode() == 200;
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) c.disconnect();
        }
    }
}
