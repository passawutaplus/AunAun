# อัปเดตแอป: Android 1.3.0 (versionCode 7) + iOS 1.2.0 — ขั้นตอนของเจ้าของ

แอปทั้งสองเปิด samecor.com อยู่แล้ว พอเว็บสลับเป็นดีไซน์ใหม่ แอปที่ใช้อยู่ตอนนี้ (Android 1.2.0, iOS 1.1.0) ก็เห็นหน้าใหม่ทันที
เวอร์ชันนี้แก้เฉพาะส่วนของแอปเอง:

- หน้าเปิดแอป แถบบน แถบล่าง และพื้นหลังตอนโหลด เป็นสีเทาอ่อน Gallery Grey `#F2F2F0` ไอคอนแถบสีเข้ม ตลอดเวลา
  (เครื่องที่เปิดโหมดมืดก็เป็นสีสว่าง เพราะดีไซน์ใหม่ไม่มีโหมดมืด)
- หน้า "ไม่มีการเชื่อมต่ออินเทอร์เน็ต" เป็นสีใหม่
- แจ้งเตือนแบบใหม่ที่ merge ไว้แล้ว: Android รูปคนทัก, ตอบกลับ / ปิดแจ้งเตือนแชทนี้ จากแจ้งเตือน, ผลงานแนะนำรายสัปดาห์มีรูปเล็กๆ
  (PR #245 #248 #249) · iPhone รูปในแจ้งเตือน, ตอบแชท, ปิดแจ้งเตือนแชทนี้ (PR #234 #235 #245)

## 1. ปล่อยเมื่อไหร่

1. เว็บสลับเป็นดีไซน์ใหม่แล้ว (PR #215 merge + production deploy)
2. อั๋นลองแอปที่ใช้อยู่ (Android 1.2.0 / iOS 1.1.0) ด้วยบัญชีจริงบนเว็บใหม่แล้ว ไม่มีปัญหา
3. ทดสอบ build ใหม่ตามข้อ 4 ผ่าน
4. ส่งทั้งสอง store วันเดียวกัน (ข้อ 5)

## 2. Build Android 1.3.0 — ที่ `F:\So1o\wt-paper` เท่านั้น (keystore + google-services.json อยู่ที่นั่น)

หลัง merge PR นี้แล้ว (PowerShell):

```powershell
cd F:\So1o\wt-paper
git checkout -- Anthem-Code/capacitor-shell/android/app/capacitor.build.gradle Anthem-Code/capacitor-shell/android/capacitor.settings.gradle
git pull
cd Anthem-Code\capacitor-shell
npm install
npx cap sync android
$env:JAVA_HOME = "C:\Program Files\Eclipse Adoptium\jdk-21.0.12.101-hotspot"
$env:SAMECOR_KEYSTORE_PASSWORD = [Net.NetworkCredential]::new('', (Read-Host "Keystore password" -AsSecureString)).Password
cd android
.\gradlew.bat bundleRelease
Remove-Item Env:SAMECOR_KEYSTORE_PASSWORD
```

- บรรทัด `git checkout` คืนไฟล์ gradle 2 ไฟล์ที่ `cap sync` เขียนทับ (ต่างกันแค่ตัวขึ้นบรรทัด) ไม่มีอะไรหาย
- ไฟล์ที่ได้: `android\app\build\outputs\bundle\release\app-release.aab` (1.3.0, versionCode 7)
- ถ้า Play บอกว่า versionCode 7 ใช้ไปแล้ว (เคยอัปโหลด 1.3.0 ไปทดสอบ) บอก Claude ให้ขยับเป็น 8

## 3. Build iOS 1.2.0 — Codemagic

1. ถ้ายังไม่เคยทำ: Apple Developer → Identifiers → `com.samecor.app` → ติ๊ก **Communication Notifications** (ของ PR #235)
2. Codemagic → AunAun → Start new build → workflow **iOS → TestFlight** → branch `main`
3. เลข build Codemagic ใส่ให้เอง (เลขใหม่ทุกครั้ง) ไม่ต้องแก้อะไร → ได้ 1.2.0 (เลข build ใหม่)
4. ประมาณ 15 นาที + Apple ประมวลผล 10–30 นาที แล้วขึ้นใน TestFlight

`codemagic.yaml` ไม่ได้เปลี่ยน (ยังเป็น `xcode: latest`) ก่อนเม.ย. 2027 ต้องใช้ Xcode 27 ขึ้นไป

## 4. ทดสอบบนเครื่องจริง (ก่อนส่งรีวิว)

**Android:** Play Console → ทดสอบภายใน (Internal testing) → สร้างรุ่นใหม่ → อัปโหลด AAB → ติดตั้งจากลิงก์ทดสอบ

| # | ทดสอบ | ผลที่ต้องได้ |
|---|---|---|
| 1 | เปิดโหมดมืดในเครื่อง แล้วเปิดแอป | หน้าเปิดแอปพื้นเทาอ่อน โลโก้ S สีเข้มตรงกลาง (ไม่ใช่พื้นดำ ไม่ใช่หุ่น Android) แถบบน/ล่างเทาอ่อน ไอคอนสีเข้ม |
| 2 | เปิดแอปค้างไว้ แล้วสลับโหมดมืด/สว่าง หรือหมุนจอ | แถบยังเทาอ่อน ไอคอนเวลา/แบตยังเห็นชัด |
| 3 | เปิดโหมดเครื่องบิน แล้วเปิดแอป | หน้า "ไม่มีการเชื่อมต่ออินเทอร์เน็ต" พื้นเทา ปุ่มสีเข้ม → ปิดโหมดเครื่องบิน กด "ลองอีกครั้ง" แล้วกลับเข้าเว็บ |
| 4 | ให้อีกบัญชีทักแชท | แจ้งเตือนมีรูปคนทัก กด "ตอบกลับ" พิมพ์ตอบได้ · "ปิดแจ้งเตือนแชทนี้" แล้วแชทนั้นไม่เด้งอีก |
| 5 | เข้าสู่ระบบ Google / LINE / Facebook · ลิงก์ samecor.com จาก LINE · ดาวน์โหลด แชร์ พิมพ์ | เหมือน 1.2.0 |

**iPhone (TestFlight):**

| # | ทดสอบ | ผลที่ต้องได้ |
|---|---|---|
| 1 | เปิดโหมดมืดในเครื่อง แล้วเปิดแอป | หน้าเปิดแอปพื้นเทาอ่อน โลโก้สีเข้ม ตัวหนังสือแถบบนสีเข้ม ทั้งแอปสว่าง (เมนูแชร์ก็สว่าง) |
| 2 | เปิดโหมดเครื่องบิน แล้วเปิดแอป | หน้าออฟไลน์แบบใหม่ |
| 3 | ให้อีกบัญชีทักแชท | แจ้งเตือนมีรูป ตอบแชทจากแจ้งเตือนได้ ปิดแจ้งเตือนแชทนี้ได้ |
| 4 | Apple / Google / LINE / Facebook · ลิงก์ samecor.com | เหมือน 1.1.0 |

## 5. ส่งรีวิว

**Google Play 1.3.0** → Production → สร้างรุ่นใหม่ → AAB เดียวกับที่ทดสอบ

- th-TH: `หน้าตาใหม่ทั้งแอป ดูผลงานชัดขึ้น ใช้ง่ายขึ้น · แจ้งเตือนแชทมีรูปคนทัก ตอบกลับจากแจ้งเตือนได้เลย · ปิดแจ้งเตือนเฉพาะแชทได้ · ผลงานแนะนำรายสัปดาห์มีรูปในแจ้งเตือน`
- en-US: `A fresh new look across the app · Chat notifications show who's writing, and you can reply right from them · Mute a single chat · Weekly picks show previews in the notification`

**App Store 1.2.0** → เลือก build ใหม่ → What's New:

- TH: `หน้าตาใหม่ทั้งแอป ดูผลงานชัดขึ้น ใช้ง่ายขึ้น · แจ้งเตือนมีรูป ตอบแชทจากแจ้งเตือนได้เลย · ปิดแจ้งเตือนเฉพาะแชทได้`
- EN: `A fresh new look across the app · Notifications show pictures, and you can reply to chats right from them · Mute a single chat`
- iOS 1.1.1 ไม่เคยอัปโหลด (อีเมลจาก App Store Connect หลัง 1.1.0 ไม่มี build ใหม่) จึงใช้ข้อความเต็มด้านบนได้เลย
- Review notes / บัญชี tester / App Privacy ใช้ของเดิม (ไม่มีข้อมูลใหม่ที่เก็บ)

### ภาพหน้าจอ (เปลี่ยนชุดเก่าทั้งหมด)

อยู่ใน `Anthem-Code/store-assets/redesign-1.3/` เรียงตามเลข 01–05 (06 รายการแชท ใส่หรือไม่ก็ได้)

| Store | โฟลเดอร์ | ขนาด | อัปโหลดที่ |
|---|---|---|---|
| Google Play | `play/` | 1080 × 1920 | Play Console → Store presence → Main store listing → Phone screenshots |
| App Store | `appstore/` | 1320 × 2868 | App Store Connect → 1.2.0 → iPhone 6.9" Display |

01 หน้าแรก (หมวด Illustration) · 02 หน้าผลงาน · 03 โปรไฟล์ · 04 อีเวนต์ · 05 แชท · 06 รายการแชท

- ถ่ายจากดีไซน์ใหม่ (เหมือน samecor.com หลังสลับ) ในโหมดแอป แถบบน/ล่างเป็นสีเทาแบบในแอป (ไม่มีนาฬิกา/แบต)
- เนื้อหาจริงที่เป็นสาธารณะ: โปรไฟล์และผลงานของอั๋นเอง (@passawut.a.plus), ภาพสเก็ต Greta ของ @parima.laisakun ในหน้าแรก,
  โปสเตอร์ Bangkok Art Biennale ในหน้าอีเวนต์ · แชทเป็นคนสมมติ (Mintra, Tum, Noi) ไม่ใช่บัญชีจริง
  ถ้าไม่อยากให้มีงานของคนอื่น บอก Claude ถ่ายใหม่ได้ (สคริปต์ `shots-1-3.mjs` ในโฟลเดอร์โน้ตของ session)

## 6. หลังปล่อย

- iOS ส่งแบบ manual release → พอผ่านรีวิว กด **Release** ใน App Store Connect
- ดู crash ใน Play Console และ Sentry 2–3 วันแรก

## ข้อสังเกต (ไม่ต้องทำก็ได้)

- ตอนเปิดแอป หลังหน้าเปิดแอปสีเทา จะเห็นหน้าโหลดของเว็บ (โลโก้วิ่ง) ที่ยังเป็นพื้นครีมมีเงาเข้มมุมซ้ายบน
  ต่างจากแถบบนสีเทานิดหน่อย ถ้าอยากให้เรียบเป็นสีเดียว บอก Claude ได้ (แก้ที่เว็บ ไม่ต้องออกแอปใหม่)

## สิ่งที่ยังไม่ได้ทดสอบ

- iOS compile ไม่ได้บน Windows → build แรกบน Codemagic คือการตรวจ compile (แก้แค่สี, Info.plist, เลขเวอร์ชัน)
- หน้าตาบนเครื่องจริงทั้งสองระบบ (ตรวจแค่ Android debug build + lint ผ่าน และเว็บส่งสี `#F2F2F0` ทุกหน้า)
