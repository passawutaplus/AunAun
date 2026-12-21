/**
 * FAQ of the "SAMECOR Open Call" campaign event (owner 2026-12-21: a highlighted event in Events with its own
 * share link and an FAQ there). Answers follow the owner's decisions of 2026-12-21.
 * Never mention tax here (owner: handled privately, like a gift), and no commission claim.
 */
import type { Entry } from "@/lib/i18n";

export type FaqItem = { q: Entry; a: Entry[] };

export const OPEN_CALL_FAQ_TITLE: Entry = { th: "คำถามที่พบบ่อย", en: "FAQ", zh: "常见问题" };

export const OPEN_CALL_FAQ: readonly FaqItem[] = [
  {
    q: { th: "ใครร่วมได้บ้าง", en: "Who can join?", zh: "谁可以参加？" },
    a: [
      {
        th: "นักวาดภาพประกอบ นักออกแบบ และศิลปินไทยทุกสายงาน ตั้งแต่ Illustration ถึง UX/UI ร่วมได้ฟรี ไม่มีค่าสมัคร",
        en: "Thai illustrators, designers and artists of every field, from Illustration to UX/UI. It's free to join.",
        zh: "所有领域的泰国插画师、设计师和艺术家，从插画到 UX/UI 均可参加，免费报名。",
      },
    ],
  },
  {
    q: { th: "ส่งผลงานยังไง", en: "How do I enter?", zh: "如何参加？" },
    a: [
      { th: "1. สมัครใช้งาน SAMECOR ฟรี ที่ samecor.com หรือแอปบน iOS และ Android", en: "1. Sign up for SAMECOR for free at samecor.com or in the iOS or Android app", zh: "1. 在 samecor.com 或 iOS、Android 应用免费注册 SAMECOR" },
      { th: "2. ลงผลงาน พร้อมชื่อและรายละเอียดของงาน", en: "2. Post a work with its title and description", zh: "2. 发布作品，填写名称和说明" },
      { th: "3. เปิดสวิตช์ “ส่งเข้าร่วม First Step” ในหน้าลงผลงาน หรือติดแฮชแท็ก #Firststep เอง", en: "3. Turn on the First Step switch on the upload page, or add the #Firststep tag yourself", zh: "3. 在发布页面打开 First Step 开关，或自行添加 #Firststep 标签" },
    ],
  },
  {
    q: { th: "ส่งได้กี่ชิ้น แล้วงานที่เคยลงไว้แล้วร่วมได้ไหม", en: "How many works can I enter, and can older works join?", zh: "可以提交几件作品？以前发布的作品可以参加吗？" },
    a: [
      { th: "ส่งได้ไม่จำกัด แต่ละผลงานนับคะแนนแยกกัน", en: "As many as you like. Each work is counted on its own.", zh: "数量不限，每件作品单独计票。" },
      { th: "งานที่ลงไว้แล้วก็ร่วมได้ เข้าไปที่หน้าแก้ไขผลงาน แล้วเปิดสวิตช์ร่วม First Step", en: "Works you posted before can join too: open the work's edit page and turn on First Step.", zh: "已发布的作品也可以参加：进入作品编辑页面，打开 First Step 开关。" },
    ],
  },
  {
    q: { th: "ต้องทำตามโจทย์ไหม", en: "Do I have to follow a theme?", zh: "必须按照主题创作吗？" },
    a: [
      {
        th: "ส่งผลงานแบบไหนก็ได้ โจทย์ชวนคิด “ก้าวแรกของคุณ” ไม่บังคับ ถ้าอยากเล่าว่างานนี้เป็นก้าวแรกของคุณยังไง ใส่ไว้ในรายละเอียดผลงานได้เลย",
        en: "Any work is welcome. The prompt “your first step” is optional: if you like, tell how this work is your first step in its description.",
        zh: "任何作品都可以。“你的第一步”只是可选的思考题，愿意的话可以在作品说明里讲讲它为什么是你的第一步。",
      },
    ],
  },
  {
    q: { th: "เปิดรับถึงเมื่อไร ประกาศผลวันไหน", en: "When does it close, and when are the results?", zh: "截止日期和公布结果是什么时候？" },
    a: [{ th: "เปิดรับผลงาน 15 ม.ค. ถึง 25 ก.พ. 2570 และประกาศผล 28 ก.พ. 2570", en: "Entries are open 15 Jan to 25 Feb 2027. Results are announced on 28 Feb 2027.", zh: "征集时间为 2027 年 1 月 15 日至 2 月 25 日，2027 年 2 月 28 日公布结果。" }],
  },
  {
    q: { th: "รางวัลมีอะไรบ้าง", en: "What are the prizes?", zh: "有哪些奖项？" },
    a: [
      { th: "SAMECOR Pick คัดเลือกโดยทีม SAMECOR", en: "SAMECOR Pick, chosen by the SAMECOR team", zh: "SAMECOR Pick：由 SAMECOR 团队评选" },
      { th: "Popular Vote ผลงานที่ได้ยอดไลก์มากที่สุดบน SAMECOR", en: "Popular Vote, the work with the most likes on SAMECOR", zh: "Popular Vote：在 SAMECOR 上获得最多点赞的作品" },
      { th: "Sponsor Pick แบรนด์ผู้สนับสนุนแต่ละแบรนด์เลือกผลงานที่ชอบ", en: "Sponsor Pick, each sponsor brand picks the work it likes", zh: "Sponsor Pick：每个赞助品牌各选一件喜欢的作品" },
      { th: "ผลงานที่ได้รับรางวัลจะติดแบดจ์ผู้ชนะ ทั้งบนการ์ดผลงานและหน้าผลงาน ไปจนถึงสิ้นปี 2570", en: "Winning works carry a winner badge on their card and page until the end of 2027.", zh: "获奖作品的卡片和作品页面会显示获奖徽章，直到 2027 年底。" },
    ],
  },
  {
    q: { th: "Popular Vote นับยังไง", en: "How is the Popular Vote counted?", zh: "Popular Vote 怎么计算？" },
    a: [
      { th: "นับจากไลก์ของผู้ใช้ที่เข้าสู่ระบบ เหมือนไลก์ผลงานทั่วไป หนึ่งบัญชีไลก์ได้หนึ่งครั้งต่อผลงาน", en: "It counts likes from signed-in users, the same likes as on any work. One account can like a work once.", zh: "按登录用户的点赞计算，和普通作品的点赞一样。每个账号对每件作品只能点赞一次。" },
      { th: "ไลก์ที่เจ้าของผลงานหรือผู้ร่วมทำงานกดเอง และไลก์ที่กดหลังปิดรับผลงานจะไม่นับ", en: "Likes from the work's own creator or collaborators, and likes made after entries close, don't count.", zh: "作者本人或合作者的点赞，以及截止后的点赞不计入。" },
      { th: "ถ้าพบการปั่นยอดไลก์ เช่น สร้างบัญชีขึ้นมาเพื่อกดไลก์ ทีม SAMECOR อาจไม่นับไลก์นั้นหรือตัดสิทธิ์ผลงาน", en: "If likes are faked, for example with accounts made just to like, the SAMECOR team may not count them or may disqualify the work.", zh: "如发现刷赞，例如专门注册账号来点赞，SAMECOR 团队可不计这些点赞或取消作品资格。" },
    ],
  },
  {
    q: { th: "คนเดียวได้หลายรางวัลไหม", en: "Can one person win more than one prize?", zh: "一个人可以获得多个奖项吗？" },
    a: [{ th: "หนึ่งคนได้สูงสุดหนึ่งรางวัล ถ้าผลงานของคนเดียวกันติดหลายรางวัล รางวัลที่เหลือจะมอบให้ผลงานลำดับถัดไป", en: "One person can win one prize at most. If their works place for several, the other prizes go to the next works in line.", zh: "每人最多获得一个奖项。若同一人的作品入选多个奖项，其余奖项将顺延给下一名作品。" }],
  },
  {
    q: { th: "ผลงานแบบไหนจะถูกตัดสิทธิ์", en: "What gets a work disqualified?", zh: "什么样的作品会被取消资格？" },
    a: [
      { th: "ผลงานที่ละเมิดลิขสิทธิ์ เนื้อหาทางเพศ หรือเนื้อหาการเมืองที่สร้างความแตกแยก ทีม SAMECOR อาจตัดสิทธิ์ได้ แม้จะมียอดไลก์สูงสุด", en: "Works that break copyright, show sexual content or divisive politics may be disqualified by the SAMECOR team, even with the most likes.", zh: "侵犯版权、含有色情内容或制造分裂的政治内容的作品，即使点赞最多，SAMECOR 团队也可取消其资格。" },
      { th: "ถ้าเจอผลงานที่ไม่เหมาะสม กดปุ่มแจ้งปัญหาที่หน้าผลงานได้เลย", en: "If you see an unsuitable work, use the report button on its page.", zh: "如发现不当作品，请在作品页面点击举报按钮。" },
    ],
  },
  {
    q: { th: "ผู้ชนะจะได้รับการติดต่อยังไง", en: "How will winners be contacted?", zh: "如何联系获奖者？" },
    a: [{ th: "ทีม SAMECOR จะติดต่อผ่านแชทในแอป อีเมล และการแจ้งเตือนบนเว็บ เพื่อขอที่อยู่สำหรับส่งของรางวัล", en: "The SAMECOR team will reach you by in-app chat, email and a website notification to ask where to send your prize.", zh: "SAMECOR 团队会通过应用内聊天、电子邮件和网站通知联系你，索取奖品的寄送地址。" }],
  },
  {
    q: { th: "มีคำถามเพิ่มเติม ถามได้ที่ไหน", en: "Where can I ask more questions?", zh: "还有问题可以在哪里问？" },
    a: [{ th: "ทักแชทหา SAMECOR ในแอปหรือบนเว็บ หรือทักผ่านเพจโซเชียลของ SAMECOR ได้ทุกช่องทาง", en: "Message SAMECOR in the app or on the website, or on any of SAMECOR's social pages.", zh: "可在应用或网站上给 SAMECOR 发消息，或通过 SAMECOR 的任何社交主页联系我们。" }],
  },
];
