/** Words of the awards field and lists (lib/awards.ts). */
import { tr, type Dict } from "@/lib/i18n";

export const AWT = {
  title: { th: "รางวัล", en: "Awards", zh: "奖项" },
  add: { th: "เพิ่มรางวัล", en: "Add an award", zh: "添加奖项" },
  award: { th: "รางวัล", en: "Award", zh: "奖项" },
  pick: { th: "เลือกรางวัล", en: "Choose an award", zh: "选择奖项" },
  other: { th: "อื่น ๆ (พิมพ์ชื่อเอง)", en: "Other (type the name)", zh: "其他（自行填写）" },
  name: { th: "ชื่อรางวัล", en: "Award name", zh: "奖项名称" },
  year: { th: "ปี", en: "Year", zh: "年份" },
  category: { th: "สาขา", en: "Category", zh: "类别" },
  categoryPh: { th: "เช่น Brand Design", en: "e.g. Brand Design", zh: "如 Brand Design" },
  result: { th: "ผล", en: "Result", zh: "结果" },
  resultPh: { th: "เช่น Winner, Gold", en: "e.g. Winner, Gold", zh: "如 Winner、Gold" },
  remove: { th: "เอารางวัลนี้ออก", en: "Remove this award", zh: "移除此奖项" },
  done: { th: "เสร็จ", en: "Done", zh: "完成" },
  full: { th: "ใส่ได้สูงสุด {n} รางวัล", en: "Up to {n} awards", zh: "最多 {n} 个奖项" },
  ofWork: { th: "จากผลงาน {title}", en: "For {title}", zh: "作品：{title}" },
} satisfies Dict;

export const awt = (k: keyof typeof AWT, vars?: Record<string, string | number>) => tr(AWT[k], vars);
