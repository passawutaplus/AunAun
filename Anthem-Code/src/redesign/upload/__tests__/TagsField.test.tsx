import { useState } from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { TagsField } from "../TagsField";

function Host({ start = "" }: { start?: string }) {
  const [v, setV] = useState(start);
  return (
    <>
      <TagsField value={v} onChange={setV} />
      <output data-testid="v">{v}</output>
    </>
  );
}

const box = () => document.getElementById("up-tags") as HTMLInputElement;
const plus = () => document.querySelector(".up-tag-add") as HTMLButtonElement | null;

describe("TagsField", () => {
  it("shows + only while typing, and + adds the tag as a chip", () => {
    render(<Host />);
    expect(plus()).toBeNull();
    fireEvent.change(box(), { target: { value: "riso" } });
    expect(plus()).not.toBeNull();
    fireEvent.click(plus()!);
    expect(screen.getByTestId("v").textContent).toBe("riso");
    expect(screen.getByText("#riso")).toBeTruthy();
    expect(box().value).toBe("");
    expect(plus()).toBeNull();
  });

  it("Enter and a comma add too; repeats are dropped", () => {
    render(<Host start="riso" />);
    fireEvent.change(box(), { target: { value: "poster" } });
    fireEvent.keyDown(box(), { key: "Enter" });
    fireEvent.change(box(), { target: { value: "Riso," } });
    expect(screen.getByTestId("v").textContent).toBe("riso, poster");
  });

  it("× and Backspace on an empty box remove tags", () => {
    render(<Host start="a, b, c" />);
    fireEvent.keyDown(box(), { key: "Backspace" });
    expect(screen.getByTestId("v").textContent).toBe("a, b");
    fireEvent.click(document.querySelector(".up-tool-x")!);
    expect(screen.getByTestId("v").textContent).toBe("b");
  });
});
