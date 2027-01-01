/** Words of the chat sheets and menus (ChatMore, ChatTools, MessageMenu, ReportPicker, GroupSheet, GroupExtras, UnsendConfirm), in the three app languages (Thai keeps its existing wording). */
import { tr, type Dict, type Vars } from "@/lib/i18n";
import type { RoomLabel } from "@/server/queries/chatExtras";

export const CHM = {
  // shared
  cancel: { th: "ยกเลิก", en: "Cancel", zh: "取消" },
  close: { th: "ปิด", en: "Close", zh: "关闭" },
  loading: { th: "กำลังโหลด…", en: "Loading…", zh: "加载中…" },
  failed: { th: "ทำไม่สำเร็จ", en: "Something went wrong", zh: "操作失败" },
  failedRetry: { th: "ทำไม่สำเร็จ ลองอีกครั้ง", en: "Something went wrong. Please try again.", zh: "操作失败，请重试" },
  you: { th: "คุณ", en: "You", zh: "你" },
  searchPeople: { th: "ค้นหาคน", en: "Search people", zh: "搜索用户" },
  message: { th: "ข้อความ", en: "Message", zh: "消息" },
  save: { th: "บันทึก", en: "Save", zh: "保存" },
  saved: { th: "บันทึกแล้ว", en: "Saved", zh: "已保存" },
  deleted: { th: "ลบแล้ว", en: "Deleted", zh: "已删除" },
  send: { th: "ส่ง", en: "Send", zh: "发送" },

  // calendar + events
  calIcs: { th: "ลงปฏิทิน Apple หรือ Outlook (ไฟล์ .ics)", en: "Add to Apple or Outlook calendar (.ics file)", zh: "添加到 Apple 或 Outlook 日历（.ics 文件）" },
  rsvpGoing: { th: "ไป", en: "Going", zh: "去" },
  rsvpMaybe: { th: "ไม่แน่ใจ", en: "Maybe", zh: "不确定" },
  rsvpNo: { th: "ไม่ไป", en: "Can't go", zh: "不去" },
  wordGoing: { th: "ไป", en: "Going", zh: "去" },
  wordMaybe: { th: "ยังไม่แน่ใจ", en: "Maybe", zh: "还不确定" },
  wordNo: { th: "ไปไม่ได้", en: "Can't go", zh: "去不了" },
  wordNone: { th: "ยังไม่ตอบ", en: "No reply yet", zh: "尚未回复" },
  meetCancelled: { th: "ยกเลิกนัดแล้ว", en: "Cancelled", zh: "已取消约见" },
  meetAnswer: { th: "ตอบนัด", en: "Reply to invite", zh: "回复邀请" },
  eventDetails: { th: "ดูรายละเอียดอีเวนต์", en: "View event details", zh: "查看活动详情" },
  meetCancel: { th: "ยกเลิกนัด", en: "Cancel plan", zh: "取消约见" },
  member: { th: "สมาชิก", en: "Member", zh: "成员" },
  goingList: { th: "คนที่ไป: {names}", en: "Going: {names}", zh: "参加的人：{names}" },
  tallyGoing: { th: "ไป", en: "Going", zh: "去" },
  tallyMaybe: { th: "ไม่แน่ใจ", en: "Maybe", zh: "不确定" },
  tallyNo: { th: "ไม่ไป", en: "Can't go", zh: "不去" },
  searchEvents: { th: "ค้นหาอีเวนต์", en: "Search events", zh: "搜索活动" },
  inviteToEvent: { th: "ชวนไป {title} ด้วยกัน", en: "Invite to {title}", zh: "邀请一起去 {title}" },
  noEventMatch: { th: "ไม่เจออีเวนต์ที่ตรงกัน", en: "No matching events", zh: "没有匹配的活动" },
  noUpcoming: { th: "ยังไม่มีอีเวนต์ที่กำลังจะมาถึง", en: "No upcoming events yet", zh: "暂无即将举行的活动" },

  // meetup form
  meetupSub: { th: "ทั้งคู่จะได้รับแจ้งเตือนก่อน 1 วัน และ 1 ชั่วโมง", en: "You'll both get a reminder a day and an hour before.", zh: "双方会在提前 1 天和 1 小时收到提醒。" },
  meetTopic: { th: "เรื่อง", en: "What", zh: "主题" },
  meetTopicPh: { th: "เช่น คุยงานโปสเตอร์ / ไปดูนิทรรศการ", en: "e.g. Talk about the poster / See an exhibition", zh: "例如：聊海报 / 去看展" },
  meetDate: { th: "วันที่", en: "Date", zh: "日期" },
  meetTime: { th: "เวลา", en: "Time", zh: "时间" },
  meetPlace: { th: "สถานที่", en: "Place", zh: "地点" },
  meetPlacePh: { th: "ร้าน / แกลเลอรี / ลิงก์ Meet", en: "Café / gallery / Meet link", zh: "店铺 / 画廊 / Meet 链接" },
  meetNote: { th: "หมายเหตุ (ไม่ใส่ก็ได้)", en: "Note (optional)", zh: "备注（可选）" },
  sendInvite: { th: "ส่งคำชวน", en: "Send invite", zh: "发送邀请" },

  // composer "+" menu and quick replies
  more: { th: "เพิ่มเติม", en: "More", zh: "更多" },
  moreEvent: { th: "ชวนไปอีเวนต์ด้วยกัน", en: "Go to an event together", zh: "一起去活动" },
  moreMeetup: { th: "ชวนนัดเจอ วัน เวลา สถานที่", en: "Set a date, time and place", zh: "约定日期、时间和地点" },
  morePoll: { th: "ถามความเห็น ให้ทุกคนโหวต", en: "Ask everyone to vote", zh: "让大家投票" },
  moreQuick: { th: "ข้อความสำเร็จรูป (พิมพ์ / ก็ได้)", en: "Saved answers (or type /)", zh: "快捷回复（也可输入 /）" },
  quickReplies: { th: "ข้อความสำเร็จรูป", en: "Quick replies", zh: "快捷回复" },
  quickEmpty: { th: "ยังไม่มีข้อความสำเร็จรูป บันทึกคำตอบที่ใช้บ่อยไว้ได้เลย", en: "No quick replies yet. Save answers you use often.", zh: "还没有快捷回复，可以保存常用的回答" },
  noMatch: { th: "ไม่มีที่ตรงกัน", en: "No matches", zh: "没有匹配项" },
  quickManage: { th: "จัดการข้อความสำเร็จรูป และตอบอัตโนมัติ", en: "Edit quick replies and away message", zh: "管理快捷回复和自动回复" },

  // chat settings
  untilNone: { th: "ไม่กำหนด", en: "No end", zh: "不限" },
  untilDays: { th: "{n} วัน", en: "{n} days", one: "1 day", zh: "{n} 天" },
  awayDefault: {
    th: "ขอบคุณที่ทักมานะ ตอนนี้ยังไม่สะดวกตอบ จะรีบกลับมาตอบเร็วที่สุด",
    en: "Thanks for your message! I can't reply right now, but I'll get back to you as soon as I can.",
    zh: "感谢你的留言！我现在不方便回复，会尽快回复你。",
  },
  chatSettings: { th: "การตั้งค่าแชท", en: "Chat settings", zh: "聊天设置" },
  quickSub: { th: "คำตอบที่บันทึกไว้ พิมพ์ / ในแชทเพื่อใช้", en: "Saved answers. Type / in a chat to use one.", zh: "已保存的回答，在聊天中输入 / 即可使用。" },
  deleteItem: { th: "ลบ {title}", en: "Delete {title}", zh: "删除 {title}" },
  quickTitle: { th: "ชื่อสั้นๆ", en: "Short name", zh: "简短名称" },
  quickTitlePh: { th: "เช่น ราคา", en: "e.g. Price", zh: "例如：价格" },
  quickBodyPh: {
    th: "เช่น ราคาเริ่มต้น 3,000 บาท แก้ได้ 2 ครั้ง ส่งงานภายใน 7 วัน",
    en: "e.g. From 3,000 THB, 2 revisions, delivered within 7 days",
    zh: "例如：起价 3,000 泰铢，可修改 2 次，7 天内交付",
  },
  addQuick: { th: "เพิ่มข้อความ", en: "Add reply", zh: "添加回复" },
  awaySub: { th: "ส่งอัตโนมัติ 1 ครั้งต่อแชท ทุก 12 ชั่วโมง (เฉพาะแชทตัวต่อตัว)", en: "Sent automatically once per chat every 12 hours (1:1 chats only).", zh: "每个聊天每 12 小时自动发送一次（仅限一对一聊天）。" },
  awayOn: { th: "เปิดตอบกลับอัตโนมัติ", en: "Turn on auto-reply", zh: "开启自动回复" },
  awayUntil: { th: "ปิดเองเมื่อครบ", en: "Turn off after", zh: "到期自动关闭" },
  awaySetUntil: { th: "ตอนนี้ตั้งไว้ถึง {when}", en: "Currently set until {when}", zh: "当前设置至 {when}" },
  awayTurnedOn: { th: "เปิดตอบกลับอัตโนมัติแล้ว", en: "Auto-reply is on", zh: "已开启自动回复" },
  awayTurnedOff: { th: "ปิดตอบกลับอัตโนมัติแล้ว", en: "Auto-reply is off", zh: "已关闭自动回复" },

  // labels
  labelPrivate: { th: "เห็นแค่คุณคนเดียว", en: "Only you can see it", zh: "仅你可见" },
  labelGroup: { th: "ป้ายของแชทนี้", en: "Label for this chat", zh: "此聊天的标签" },
  label_inquiry: { th: "สอบถาม", en: "Inquiry", zh: "咨询" },
  label_working: { th: "กำลังทำ", en: "Working", zh: "进行中" },
  label_awaiting_payment: { th: "รอจ่าย", en: "Awaiting payment", zh: "待付款" },
  label_done: { th: "เสร็จแล้ว", en: "Done", zh: "已完成" },
  noteLabel: { th: "โน้ตส่วนตัว", en: "Private note", zh: "私人备注" },
  notePlaceholder: { th: "จดเรื่องของคนนี้ไว้ เห็นแค่คุณคนเดียว", en: "Notes about this person, only you can see them", zh: "关于此人的备注，仅你可见" },
  noteSaving: { th: "กำลังบันทึก…", en: "Saving…", zh: "正在保存…" },
  noteSaved: { th: "บันทึกแล้ว", en: "Saved", zh: "已保存" },
  noteFailed: { th: "บันทึกไม่สำเร็จ", en: "Could not save", zh: "保存失败" },

  // comments on a picture
  annotateSub: { th: "แตะจุดบนรูปเพื่อคอมเมนต์", en: "Tap a spot on the picture to comment.", zh: "点击图片上的位置即可评论。" },
  annotateRead: { th: "คอมเมนต์บนรูปนี้", en: "Comments on this picture", zh: "此图片上的评论" },
  annotateImg: { th: "รูปที่คอมเมนต์", en: "Picture being commented on", zh: "被评论的图片" },
  annotateItem: { th: "คอมเมนต์ {n}: {body}", en: "Comment {n}: {body}", zh: "评论 {n}：{body}" },
  reopen: { th: "เปิดอีกครั้ง", en: "Reopen", zh: "重新打开" },
  resolved: { th: "แก้แล้ว", en: "Resolved", zh: "已解决" },
  deleteComment: { th: "ลบคอมเมนต์", en: "Delete comment", zh: "删除评论" },
  noComments: { th: "ยังไม่มีคอมเมนต์", en: "No comments yet", zh: "暂无评论" },
  commentHere: { th: "คอมเมนต์ตรงจุดนี้", en: "Comment on this spot", zh: "评论此处" },
  commentHerePh: { th: "คอมเมนต์ตรงจุดนี้ เช่น ขยับโลโก้ขึ้นนิดนึง", en: "Comment on this spot, e.g. move the logo up a bit", zh: "评论此处，例如：把 logo 往上移一点" },

  // collab / quote tools
  toolCollab: { th: "ชวนคอลแลป", en: "Invite to collab", zh: "邀请合作" },
  toolQuote: { th: "ทำใบเสนอราคา", en: "Make a quote", zh: "制作报价单" },
  toolsLabel: { th: "ชวนทำงานด้วยกัน: ชวนคอลแลป หรือ ทำใบเสนอราคา", en: "Work together: invite to collab or make a quote", zh: "一起工作：邀请合作或制作报价单" },
  toolsTitle: { th: "ชวนทำงานด้วยกัน", en: "Work together", zh: "一起工作" },
  tools: { th: "เครื่องมือ", en: "Tools", zh: "工具" },

  // unsend
  unsendAsk: { th: "ยกเลิกการส่งข้อความนี้?", en: "Unsend this message?", zh: "撤回这条消息？" },
  unsendSub: { th: "อีกฝ่ายจะไม่เห็นข้อความนี้แล้วนะ", en: "They won't see it anymore.", zh: "对方将看不到这条消息。" },
  keep: { th: "เก็บไว้", en: "Keep", zh: "保留" },
  unsend: { th: "ยกเลิกส่ง", en: "Unsend", zh: "撤回" },

  // message menu
  msgOptions: { th: "ตัวเลือกข้อความ", en: "Message options", zh: "消息选项" },
  sendEmoji: { th: "ส่งอีโมจิ", en: "Send emoji", zh: "发送表情" },
  emojiRemove: { th: "เอา {e} ออก", en: "Remove {e}", zh: "移除 {e}" },
  emojiSend: { th: "ส่ง {e}", en: "Send {e}", zh: "发送 {e}" },
  linkLeaveTitle: { th: "กำลังออกจาก SAMECOR", en: "You're leaving SAMECOR", zh: "即将离开 SAMECOR" },
  linkLeaveSub: { th: "เว็บนี้อยู่นอก SAMECOR เปิดเฉพาะเมื่อคุณรู้จักคนที่ส่งมา", en: "This site is outside SAMECOR. Open it only if you know who sent it.", zh: "该网站不在 SAMECOR 内，仅在认识发送者时打开。" },
  linkRiskyTitle: { th: "ลิงก์นี้ดูไม่ปลอดภัย", en: "This link looks unsafe", zh: "此链接看起来不安全" },
  linkStay: { th: "ยกเลิก", en: "Cancel", zh: "取消" },
  linkOpen: { th: "เปิดลิงก์", en: "Open link", zh: "打开链接" },
  linkOpenAnyway: { th: "เปิดต่อ", en: "Open anyway", zh: "仍然打开" },
  linkReport: { th: "รายงานคนนี้", en: "Report this person", zh: "举报此人" },
  noChatMatch: { th: "ไม่มีแชทที่ตรงกัน", en: "No matching chats", zh: "没有匹配的聊天" },
  noChatToForward: { th: "ยังไม่มีแชทอื่นให้ส่งต่อ", en: "No other chats to forward to yet", zh: "暂无可转发的其他聊天" },
  chipMine: { th: " รวมของคุณ", en: ", including yours", zh: "，包括你的" },

  // report
  reportSpam: { th: "สแปม / โฆษณา", en: "Spam / ads", zh: "垃圾信息 / 广告" },
  reportHarassment: { th: "คุกคาม / พูดจาไม่ดี", en: "Harassment / abuse", zh: "骚扰 / 辱骂" },
  reportScam: { th: "หลอกลวง / Scam", en: "Scam / fraud", zh: "诈骗" },
  reportNsfw: { th: "เนื้อหา 18+ / ไม่เหมาะสม", en: "18+ / inappropriate content", zh: "18+ / 不当内容" },
  reportImpersonation: { th: "ปลอมเป็นคนอื่น", en: "Pretending to be someone else", zh: "冒充他人" },
  reportOther: { th: "อื่นๆ", en: "Other", zh: "其他" },
  reportTitle: { th: "รายงาน {name}", en: "Report {name}", zh: "举报 {name}" },
  reportSub: { th: "เกิดอะไรขึ้น บอกเราหน่อยนะ ทีมงานจะตรวจสอบให้", en: "Tell us what happened. Our team will take a look.", zh: "告诉我们发生了什么，我们的团队会核查。" },
  reportSend: { th: "ส่งรายงาน", en: "Send report", zh: "提交举报" },

  // new group
  groupSub: { th: "ตั้งชื่อกลุ่ม แล้วเลือกคนจากที่คุณติดตาม", en: "Name the group, then pick people you follow.", zh: "为群组命名，然后从你关注的人中选择。" },
  groupName: { th: "ชื่อกลุ่ม", en: "Group name", zh: "群组名称" },
  pickMembers: { th: "เลือกสมาชิก", en: "Pick members", zh: "选择成员" },
  noPerson: { th: "ไม่เจอคนนี้", en: "No one found", zh: "未找到此人" },
  noFollowing: { th: "ยังไม่ได้ติดตามใคร ติดตามคนก่อนแล้วชวนเข้ากลุ่มได้นะ", en: "You don't follow anyone yet. Follow people first, then add them.", zh: "你还没有关注任何人，先关注再邀请进群吧" },
  createGroup: { th: "สร้างกลุ่ม", en: "Create group", zh: "创建群组" },

  // polls
  pollSub: { th: "ถามความเห็นในกลุ่ม ตัวเลือก 2–6 ข้อ", en: "Ask the group. 2–6 options.", zh: "向群组提问，2–6 个选项" },
  pollQuestion: { th: "คำถาม", en: "Question", zh: "问题" },
  pollOption: { th: "ตัวเลือก {n}", en: "Option {n}", zh: "选项 {n}" },
  pollOptionRemove: { th: "ลบตัวเลือก {n}", en: "Remove option {n}", zh: "删除选项 {n}" },
  pollAddOption: { th: "+ เพิ่มตัวเลือก", en: "+ Add option", zh: "+ 添加选项" },
  pollMulti: { th: "เลือกได้หลายข้อ", en: "Allow multiple answers", zh: "允许多选" },
  pollSend: { th: "ส่งโหวต", en: "Send poll", zh: "发起投票" },
  pollOptions: { th: "ตัวเลือก", en: "Options", zh: "选项" },
  pollVoted: { th: "{n} คนโหวตแล้ว", en: "{n} people voted", one: "1 person voted", zh: "{n} 人已投票" },
  pollNoVotes: { th: "ยังไม่มีใครโหวต", en: "No votes yet", zh: "还没有人投票" },
  pollClose: { th: "ปิดโหวต", en: "Close poll", zh: "结束投票" },

  // pins
  pinnedMsg: { th: "ข้อความที่ปักหมุด: {text}", en: "Pinned message: {text}", zh: "置顶消息：{text}" },
  pinNext: { th: "ปักหมุด {n} จาก {total} กดดูอันถัดไป", en: "Pin {n} of {total}. Tap for the next one.", zh: "置顶 {n}/{total}，点击查看下一条" },
  unpinThis: { th: "เลิกปักหมุดข้อความนี้", en: "Unpin this message", zh: "取消置顶此消息" },
  unpin: { th: "เลิกปักหมุด", en: "Unpin", zh: "取消置顶" },

  // invite link
  inviteCopied: { th: "คัดลอกลิงก์เชิญแล้ว", en: "Invite link copied", zh: "已复制邀请链接" },
  inviteCopyFailed: { th: "คัดลอกไม่ได้ กดค้างที่ลิงก์แล้วคัดลอกเองนะ", en: "Couldn't copy. Press and hold the link to copy it.", zh: "无法复制，请长按链接手动复制" },
  inviteRenewed: { th: "ปิดลิงก์เก่าแล้ว ได้ลิงก์ใหม่", en: "Old link turned off. Here's a new one.", zh: "旧链接已失效，已生成新链接" },
  inviteSub: { th: "ใครมีลิงก์นี้เข้ากลุ่มได้เลย ใช้ได้ 7 วัน", en: "Anyone with this link can join. Valid for 7 days.", zh: "任何人通过此链接都能入群，有效期 7 天" },
  inviteMakeFailed: { th: "สร้างลิงก์ไม่สำเร็จ ลองอีกครั้ง", en: "Couldn't make the link. Please try again.", zh: "生成链接失败，请重试" },
  inviteLink: { th: "ลิงก์เชิญ", en: "Invite link", zh: "邀请链接" },
  inviteMaking: { th: "กำลังสร้างลิงก์…", en: "Making link…", zh: "正在生成链接…" },
  inviteRenew: { th: "เปลี่ยนลิงก์", en: "New link", zh: "更换链接" },
  inviteCopy: { th: "คัดลอกลิงก์", en: "Copy link", zh: "复制链接" },
  joinFailed: { th: "เข้ากลุ่มไม่สำเร็จ ลองอีกครั้ง", en: "Couldn't join. Please try again.", zh: "入群失败，请重试" },
  joinBad: { th: "ลิงก์นี้หมดอายุหรือถูกปิดแล้ว ขอลิงก์ใหม่จากคนในกลุ่มนะ", en: "This link has expired or was turned off. Ask a member for a new one.", zh: "此链接已过期或已关闭，请向群成员索取新链接" },
  group: { th: "กลุ่ม", en: "Group", zh: "群组" },
  members: { th: "{n} คน", en: "{n} members", one: "1 member", zh: "{n} 人" },
  notNow: { th: "ไม่ใช่ตอนนี้", en: "Not now", zh: "暂不" },
  join: { th: "เข้ากลุ่ม", en: "Join", zh: "加入" },

  // notify
  notifyMentions: { th: "แจ้งเตือนเฉพาะตอนมีคน @ คุณ", en: "Only when someone @mentions you", zh: "仅在有人 @ 你时通知" },
  notifyAll: { th: "แจ้งเตือนทุกข้อความ", en: "Every message", zh: "所有消息都通知" },
  notifyGroup: { th: "แจ้งเตือนของกลุ่มนี้", en: "Notifications for this group", zh: "此群组的通知" },
} satisfies Dict;

export type ChatMoreKey = keyof typeof CHM;

/** Private room label in the current language (chips, tags, list filter). */
export const labelWord = (l: RoomLabel, vars?: Vars) => tr(CHM[`label_${l}`], vars);
