/**
 * Settings → the (i) next to each row (owner 2026-12-11): the short grey line under a row went away; the full
 * explanation opens in a sheet as numbered points. One point per line ("\n").
 */
import { tr, type Dict } from "@/lib/i18n";

export const SET_INFO = {
  language: {
    th: "เปลี่ยนภาษาของเมนู ปุ่ม และข้อความในเว็บกับแอป\nมีผลทันที และจำไว้ในเครื่องนี้\nชื่องาน คำอธิบาย และข้อความแชทที่คนอื่นเขียน ยังเป็นภาษาเดิมที่เขาพิมพ์",
    en: "Changes the language of menus, buttons and messages on the site and app\nTakes effect right away and is remembered on this device\nTitles, descriptions and chat messages written by others stay in the language they were written in",
    zh: "更改网站和应用中菜单、按钮和提示的语言\n立即生效，并在本设备上记住\n他人填写的作品标题、描述和聊天消息保持原文语言",
  },
  handle: {
    th: "Handle คือชื่อในลิงก์โปรไฟล์ของคุณ เช่น samecor.com/@ชื่อ\nใช้ได้เฉพาะ a–z 0–9 . _ ยาว 3–30 ตัว\nเปลี่ยนแล้วต้องรอ 30 วันจึงเปลี่ยนได้อีก\nลิงก์เก่าที่เคยแชร์ไว้จะใช้ไม่ได้ ควรอัปเดตลิงก์ในโซเชียลด้วย",
    en: "Your handle is the name in your profile link, e.g. samecor.com/@name\nUse only a–z 0–9 . _, 3–30 characters\nAfter a change you must wait 30 days to change it again\nOld links you shared stop working, so update the link on your socials too",
    zh: "用户名是你主页链接中的名字，例如 samecor.com/@名字\n仅限 a–z 0–9 . _，3–30 个字符\n修改后需等待 30 天才能再次修改\n之前分享的旧链接将失效，请同时更新社交平台上的链接",
  },
  email: {
    th: "ใช้เข้าสู่ระบบ รับลิงก์ตั้งรหัสผ่าน และรับอีเมลแจ้งเตือน\nเปลี่ยนแล้ว ระบบส่งลิงก์ยืนยันไปที่อีเมลใหม่\nกดลิงก์ในอีเมลใหม่ก่อน อีเมลใหม่จึงจะใช้ได้ ระหว่างนี้อีเมลเดิมยังใช้อยู่\nคนอื่นไม่เห็นอีเมลนี้",
    en: "Used to sign in, get password links and receive e-mail notifications\nWhen you change it, a confirmation link goes to the new address\nThe new address works only after you open that link; until then the old one stays in use\nOther people never see this address",
    zh: "用于登录、接收设置密码的链接和邮件通知\n修改后，系统会向新邮箱发送确认链接\n点击新邮箱中的链接后才会生效，在此之前仍使用原邮箱\n其他人看不到这个邮箱",
  },
  password: {
    th: "กดปุ่ม ระบบส่งลิงก์ไปที่อีเมลของบัญชี\nเปิดอีเมล กดลิงก์ แล้วตั้งรหัสผ่านใหม่\nถ้าเข้าด้วย Google หรือ LINE ก็ตั้งรหัสผ่านเพิ่มได้ เพื่อเข้าด้วยอีเมลอีกทาง\nไม่เห็นอีเมล ลองดูในโฟลเดอร์ Spam หรือ Promotions",
    en: "Press the button and a link is sent to your account e-mail\nOpen the e-mail, follow the link and set a new password\nIf you sign in with Google or LINE you can add a password too, to sign in with e-mail as well\nNo e-mail? Check your Spam or Promotions folder",
    zh: "点击按钮，系统会向账户邮箱发送链接\n打开邮件，点击链接并设置新密码\n如果你用 Google 或 LINE 登录，也可以另设密码，以便用邮箱登录\n没收到邮件？请查看垃圾邮件或推广邮件文件夹",
  },
  devices: {
    th: "นับทุกเครื่องที่ยังเข้าสู่ระบบบัญชีนี้อยู่ รวมเครื่องนี้\nกด “ออกจากอุปกรณ์อื่น” เครื่องอื่นทั้งหมดต้องเข้าสู่ระบบใหม่\nเครื่องนี้ยังใช้งานต่อได้\nถ้าสงสัยว่ามีคนอื่นเข้าบัญชี ให้ออกจากอุปกรณ์อื่นแล้วเปลี่ยนรหัสผ่านด้วย",
    en: "Counts every device still signed in to this account, including this one\n“Sign out other devices” makes all the others sign in again\nThis device stays signed in\nIf you think someone else is using your account, sign out other devices and change your password",
    zh: "统计仍登录此账户的所有设备（含本机）\n点击“退出其他设备”后，其他设备都需要重新登录\n本机保持登录\n如果怀疑他人登录了你的账户，请退出其他设备并修改密码",
  },
  push: {
    th: "แจ้งเตือนเด้งบนเครื่องนี้ เมื่อมีคนทัก ติดตาม หรือถูกใจงาน\nตั้งแยกทีละเครื่อง เปิดบนมือถือแล้ว คอมยังต้องเปิดเองอีกที\nครั้งแรกเบราว์เซอร์หรือแอปจะถามอนุญาต ให้กด “อนุญาต”\nถ้าเคยกดบล็อกไว้ ต้องไปเปิดในตั้งค่าของเบราว์เซอร์หรือเครื่องก่อน\nเลือกเรื่องที่อยากให้เด้งได้ในรายการด้านล่าง",
    en: "Pop-up alerts on this device when someone messages, follows or likes your work\nSet per device: turning it on on your phone doesn't turn it on on your computer\nThe first time, the browser or app asks for permission; choose “Allow”\nIf you blocked it before, allow it again in the browser or phone settings first\nPick which kinds of alerts you want in the list below",
    zh: "有人私信、关注或点赞你的作品时，在本设备弹出提醒\n每台设备单独设置，手机开启后电脑仍需另外开启\n第一次会询问是否允许通知，请选择“允许”\n如果之前拒绝过，需要先在浏览器或手机设置中重新允许\n可在下方列表选择要提醒的内容",
  },
  recs: {
    th: "แนะนำงานใหม่จากคนที่คุณติดตาม\nส่งไม่เกินวันละครั้ง\nไม่มีงานใหม่ ก็ไม่ส่ง",
    en: "Suggests new work from people you follow\nAt most once a day\nNothing new, nothing sent",
    zh: "推荐你关注的人的新作品\n每天最多一次\n没有新作品就不发送",
  },
  chat: {
    th: "แจ้งเมื่อมีคนทักทายคุณครั้งแรก หรือตอบแชท\nห้องที่ปิดเสียงไว้จะไม่แจ้ง\nปิดตรงนี้แล้ว ข้อความยังเข้าแชทตามปกติ แค่ไม่เด้งบอก",
    en: "Alerts you when someone says hi for the first time or replies in a chat\nMuted chats don't alert you\nTurning this off still delivers messages, just without the alert",
    zh: "有人首次打招呼或回复聊天时提醒你\n已静音的聊天不会提醒\n关闭后消息仍会正常收到，只是不再提醒",
  },
  comment: {
    th: "แจ้งเมื่อมีคนคอมเมนต์บนงานของคุณ\nกดที่แจ้งเตือนเพื่อไปที่คอมเมนต์นั้น",
    en: "Alerts you when someone comments on your work\nTap the alert to go straight to the comment",
    zh: "有人评论你的作品时提醒你\n点击提醒可直接查看该评论",
  },
  follow: {
    th: "แจ้งเมื่อมีคนกดติดตามคุณ\nกดที่แจ้งเตือนเพื่อดูโปรไฟล์ของเขา",
    en: "Alerts you when someone follows you\nTap the alert to see their profile",
    zh: "有人关注你时提醒你\n点击提醒可查看对方主页",
  },
  event: {
    th: "Open call ที่คุณกด “สนใจ” ไว้ จะเตือนเมื่อเหลือ 3 วันก่อนปิดรับ\nถ้าคุณเป็นคนจัดงาน จะได้สรุปคนสนใจงานของคุณ",
    en: "Open calls you marked “Interested” remind you 3 days before they close\nIf you host an event, you get a summary of who is interested",
    zh: "你标记“感兴趣”的征集会在截止前 3 天提醒你\n如果你是主办方，会收到感兴趣人数的摘要",
  },
  moment: {
    th: "แจ้งเมื่อมีคนถูกใจโมเมนต์ของคุณ\nแจ้งเมื่อมีโมเมนต์ใหม่ในงานที่คุณจัด\nหลังงานจบ ชวนแชร์ภาพบรรยากาศของงานที่คุณไป",
    en: "Alerts you when someone likes your moment\nAlerts you about new moments at events you host\nAfter an event, reminds you to share photos from it",
    zh: "有人点赞你的瞬间时提醒你\n你举办的活动有新瞬间时提醒你\n活动结束后，提醒你分享现场照片",
  },
  weekly: {
    th: "ส่งอีเมลทุกวันจันทร์ สรุปสัปดาห์ที่แล้ว (เวลาไทย)\nมียอดวิว ผู้ติดตามใหม่ ไลก์ และงานที่คนดูมากที่สุด\nพร้อม Open call ที่ใกล้ปิดรับซึ่งตรงกับงานของคุณ และอีเวนต์สัปดาห์นี้\nสัปดาห์ไหนไม่มีอะไรใหม่ จะไม่ส่ง\nทุกอีเมลมีลิงก์ “เลิกรับอีเมลนี้” กดครั้งเดียวก็หยุดได้",
    en: "An e-mail every Monday summing up last week (Thai time)\nViews, new followers, likes and your most viewed work\nPlus open calls closing soon that match your work, and this week's events\nWeeks with nothing new are skipped\nEvery e-mail has a one-click “Unsubscribe” link",
    zh: "每周一发送邮件，汇总上周情况（泰国时间）\n包括浏览量、新关注者、点赞和最受关注的作品\n以及与你作品相符、即将截止的征集和本周活动\n没有新内容的那周不发送\n每封邮件都有一键“退订”链接",
  },
  greet: {
    th: "“ทุกคน”: ใครก็เริ่มแชทใหม่กับคุณได้\n“คนที่ฉันติดตาม”: เฉพาะคนที่คุณติดตามอยู่เท่านั้นที่เริ่มแชทใหม่ได้\nคนอื่นจะเห็นว่าคุณรับทักทายเฉพาะคนที่คุณติดตาม\nแชทที่คุยกันอยู่แล้วไม่ได้รับผล ยังคุยต่อได้ตามปกติ",
    en: "“Everyone”: anyone can start a new chat with you\n“People I follow”: only people you follow can start a new chat\nOthers see that you only take hellos from people you follow\nChats you already have aren't affected",
    zh: "“所有人”：任何人都可以与你发起新聊天\n“我关注的人”：只有你关注的人可以发起新聊天\n其他人会看到你只接受关注对象的招呼\n已有的聊天不受影响，可继续正常聊天",
  },
  showCreators: {
    th: "เปิด: โปรไฟล์ของคุณขึ้นในหน้า Creators ให้คนค้นเจอ\nปิด: ไม่ขึ้นในหน้า Creators\nแม้ปิดไว้ คนที่มีลิงก์ยังเปิดโปรไฟล์และงานของคุณได้\nงานของคุณยังขึ้นในหน้า Showcase ตามปกติ",
    en: "On: your profile is listed on the Creators page so people can find you\nOff: you're not listed on the Creators page\nEven when off, anyone with your link can still open your profile and work\nYour work still appears in Showcase as usual",
    zh: "开启：你的主页会出现在“创作者”页面，方便他人发现你\n关闭：不出现在“创作者”页面\n即使关闭，有链接的人仍可打开你的主页和作品\n你的作品仍会正常出现在作品展示中",
  },
  googleFind: {
    th: "เปิด: Google และเครื่องมือค้นหาอื่นค้นเจอโปรไฟล์และงานที่เปิดสาธารณะของคุณ\nปิด: ขอให้เครื่องมือค้นหาไม่เก็บหน้าของคุณ\nหลังปิด Google อาจใช้เวลาหลายวันถึงหลายสัปดาห์กว่าผลค้นหาเดิมจะหายไป\nงานที่ตั้งเป็นส่วนตัว ไม่ขึ้นในผลค้นหาอยู่แล้ว",
    en: "On: Google and other search engines can find your public profile and work\nOff: search engines are asked not to list your pages\nAfter turning it off, old results can take days to weeks to drop out of Google\nPrivate work never shows up in search",
    zh: "开启：Google 等搜索引擎可以搜到你公开的主页和作品\n关闭：要求搜索引擎不收录你的页面\n关闭后，Google 可能需要数天到数周才会移除旧的搜索结果\n设为私密的作品本来就不会出现在搜索结果中",
  },
  blocked: {
    th: "คนที่คุณบล็อก ทักแชทคุณไม่ได้ และไม่เห็นคุณในรายการแนะนำ\nเขาไม่ได้รับแจ้งว่าถูกบล็อก\nบล็อกได้จากเมนู ⋯ ในแชทหรือบนโปรไฟล์ของเขา\nกด “ดูรายชื่อ” เพื่อปลดบล็อก",
    en: "People you block can't message you and don't see you in suggestions\nThey aren't told that they were blocked\nBlock someone from the ⋯ menu in a chat or on their profile\nPress “View list” to unblock",
    zh: "被你屏蔽的人无法私信你，也不会在推荐中看到你\n对方不会收到被屏蔽的通知\n可在聊天或对方主页的 ⋯ 菜单中屏蔽\n点击“查看名单”可解除屏蔽",
  },
  exportData: {
    th: "ดาวน์โหลดสำเนาข้อมูลบัญชีของคุณเป็นไฟล์ JSON\nมีข้อมูลโปรไฟล์ ผลงาน และการตั้งค่า\nไฟล์รูปและวิดีโอไม่ได้อยู่ในไฟล์นี้ มีแต่ลิงก์\nเก็บไฟล์ไว้ในที่ปลอดภัย เพราะมีข้อมูลส่วนตัวของคุณ",
    en: "Downloads a copy of your account data as a JSON file\nIncludes your profile, work and settings\nPictures and videos aren't inside the file, only their links\nKeep the file somewhere safe: it holds your personal data",
    zh: "将你的账户数据副本下载为 JSON 文件\n包括主页、作品和设置\n文件中不含图片和视频本身，只有链接\n请妥善保存该文件，因为其中含有你的个人信息",
  },
  stats: {
    th: "เลือกได้ว่าจะให้นับสถิติการใช้งาน เช่น หน้าที่เปิดบ่อย\nเราใช้สถิตินี้แค่ปรับปรุงแอป ไม่ขายและไม่ใช้ยิงโฆษณา\nปิดแล้ว แอปยังใช้งานได้ครบทุกอย่าง",
    en: "Choose whether usage stats are counted, such as which pages are opened most\nWe use them only to improve the app, never to sell or for ads\nWith it off, everything in the app still works",
    zh: "选择是否统计使用情况，例如常打开的页面\n这些数据只用于改进应用，不会出售，也不用于广告\n关闭后，应用的所有功能仍可正常使用",
  },
  cookies: {
    th: "เลือกว่าจะให้เว็บเก็บอะไรในเครื่องนี้\n“จำเป็นเท่านั้น”: เก็บแค่ที่ต้องใช้ เช่น การเข้าสู่ระบบและภาษา\n“ยอมรับทั้งหมด”: นับสถิติการใช้งานด้วย เพื่อช่วยปรับปรุงเว็บ\nเปลี่ยนใจได้ทุกเมื่อจากตรงนี้",
    en: "Choose what the site may store on this device\n“Essential only”: only what's needed, such as staying signed in and your language\n“Accept all”: also counts visits, to help us improve the site\nYou can change your mind here at any time",
    zh: "选择网站可在此设备上存储的内容\n“仅必要”：只保存必需的内容，例如登录状态和语言\n“全部接受”：同时统计访问情况，帮助我们改进网站\n可随时在这里更改",
  },
  whoSees: {
    th: "เลือกว่าข้อมูลไหนบนโปรไฟล์ให้คนอื่นเห็น\nเปิด = ทุกคนเห็น · ปิด = ซ่อน (คุณยังเห็นเองและแก้ได้)\nกด “ดูแบบคนอื่นเห็น” เพื่อเช็กหน้าโปรไฟล์จริง",
    en: "Choose which parts of your profile others can see\nOn = everyone sees it · Off = hidden (you still see and edit it)\nPress “See as others do” to check your real profile",
    zh: "选择主页上哪些信息对他人可见\n开启 = 所有人可见 · 关闭 = 隐藏（你自己仍可查看和编辑）\n点击“以他人视角查看”检查实际主页效果",
  },
} satisfies Dict;

export type InfoKey = keyof typeof SET_INFO;

export const infoSteps = (key: InfoKey): string[] => tr(SET_INFO[key]).split("\n");
