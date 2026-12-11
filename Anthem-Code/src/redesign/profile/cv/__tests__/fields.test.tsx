import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EMPTY_PROFILE_ADDRESS, PROFILE_ADDRESS_EDITOR_COPY_TH, type ProfileAddress } from "@/lib/profileAddress";
import { CvAddressEditor } from "../CvAddress";
import { CvBirthDate } from "../CvBirthDate";
import { CvSkillsEditor } from "../CvSkills";

function Skills({ start = [] as string[] }) {
  const [v, setV] = useState(start);
  return <CvSkillsEditor value={v} onChange={setV} />;
}

function Address({ start, onKeyUp }: { start: ProfileAddress; onKeyUp?: () => void }) {
  const [v, setV] = useState(start);
  return (
    <div onKeyDown={onKeyUp}>
      <CvAddressEditor value={v} onChange={setV} copy={PROFILE_ADDRESS_EDITOR_COPY_TH} idPrefix="t-addr" />
    </div>
  );
}

describe("CvSkillsEditor", () => {
  it("adds a typed skill with Enter (catalog names stored in English) and removes it on tap", () => {
    render(<Skills />);
    const input = screen.getByRole("textbox", { name: "ค้นหาทักษะ" });

    fireEvent.change(input, { target: { value: "ออกแบบโลโก้" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByRole("button", { name: "ลบ Logo Design" })).toBeInTheDocument();
    expect(input).toHaveValue("");

    fireEvent.change(input, { target: { value: "Kinetic type" } });
    expect(screen.getByText("ไม่อยู่ในรายการ — กด Enter เพื่อเพิ่ม “Kinetic type”")).toBeInTheDocument();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByRole("button", { name: "ลบ Kinetic type" })).toBeInTheDocument();

    // the same skill twice is ignored
    fireEvent.change(input, { target: { value: "logo design" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getAllByRole("button", { name: /^ลบ / })).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "ลบ Logo Design" }));
    expect(screen.queryByRole("button", { name: "ลบ Logo Design" })).not.toBeInTheDocument();
  });
});

describe("CvAddressEditor", () => {
  const bangrak: ProfileAddress = { ...EMPTY_PROFILE_ADDRESS, province: "กรุงเทพมหานคร", district: "บางรัก" };

  it("picks a subdistrict with the keyboard and fills the postal code", () => {
    render(<Address start={bangrak} />);
    const sub = screen.getByRole("combobox", { name: "ตำบล / แขวง" });
    expect(sub).toHaveAttribute("aria-expanded", "false");

    fireEvent.change(sub, { target: { value: "สี" } });
    expect(sub).toHaveAttribute("aria-expanded", "true");
    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(2);
    expect(options[0]).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(sub, { key: "ArrowDown" });
    const second = screen.getAllByRole("option")[1];
    expect(second).toHaveAttribute("aria-selected", "true");
    expect(sub).toHaveAttribute("aria-activedescendant", second.id);

    const want = second.textContent;
    fireEvent.keyDown(sub, { key: "Enter" });
    expect(sub).toHaveAttribute("aria-expanded", "false");
    expect(sub).toHaveValue(want);
    expect(screen.getByLabelText("รหัสไปรษณีย์")).toHaveValue("10500");
  });

  it("Escape closes only the list and puts the saved value back", () => {
    const outer = vi.fn();
    render(<Address start={bangrak} onKeyUp={outer} />);
    const district = screen.getByRole("combobox", { name: "อำเภอ / เขต" });

    fireEvent.change(district, { target: { value: "zzz" } });
    expect(screen.getByText("ไม่พบ")).toBeInTheDocument();
    fireEvent.keyDown(district, { key: "Escape" });
    expect(district).toHaveAttribute("aria-expanded", "false");
    expect(district).toHaveValue("บางรัก");
    expect(outer).not.toHaveBeenCalled();
  });

  it("a new province clears district, subdistrict and postal code", () => {
    render(<Address start={{ ...bangrak, subdistrict: "สีลม", postalCode: "10500" }} />);
    const province = screen.getByRole("combobox", { name: "จังหวัด" });
    fireEvent.click(province);
    fireEvent.change(province, { target: { value: "เชียงใหม่" } });
    fireEvent.click(screen.getByRole("option", { name: "เชียงใหม่" }));

    expect(province).toHaveValue("เชียงใหม่");
    expect(screen.getByRole("combobox", { name: "อำเภอ / เขต" })).toHaveValue("");
    expect(screen.getByRole("combobox", { name: "ตำบล / แขวง" })).toBeDisabled();
    expect(screen.getByLabelText("รหัสไปรษณีย์")).toHaveValue("");
  });
});

describe("CvBirthDate", () => {
  const labels = { day: "วัน", month: "เดือน", year: "ปี ค.ศ.", invalid: "วันเกิดไม่ถูกต้อง" };

  it("says the date is not valid and sends nothing, then sends the ISO date once it is", () => {
    const onChange = vi.fn();
    render(<CvBirthDate value="" onChange={onChange} lang="th" labels={labels} />);

    fireEvent.change(screen.getByRole("combobox", { name: "วัน" }), { target: { value: "31" } });
    fireEvent.change(screen.getByRole("combobox", { name: "เดือน" }), { target: { value: "02" } });
    fireEvent.change(screen.getByRole("textbox", { name: "ปี ค.ศ." }), { target: { value: "2000" } });

    expect(screen.getByRole("alert")).toHaveTextContent("วันเกิดไม่ถูกต้อง");
    expect(onChange).toHaveBeenLastCalledWith("");

    fireEvent.change(screen.getByRole("combobox", { name: "วัน" }), { target: { value: "29" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(onChange).toHaveBeenLastCalledWith("2000-02-29");
  });
});
