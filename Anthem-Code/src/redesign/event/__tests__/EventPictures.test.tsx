import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import EventPictures from "../EventPictures";
import { u } from "../../text/ui";

const show = (pictures: string[]) =>
  render(
    <MemoryRouter>
      <main className="ev-m">
        <EventPictures pictures={pictures} title="BLACK" size={() => null} />
      </main>
    </MemoryRouter>,
  );

describe("EventPictures", () => {
  it("opens the big picture and closes it beside the picture, not on it", () => {
    show(["https://x.test/a.jpg", "https://x.test/b.jpg"]);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: u("epOpen") })[0]);
    const view = screen.getByRole("dialog", { name: u("epPics") });
    fireEvent.click(view.querySelector("img")!);
    expect(screen.queryByRole("dialog")).not.toBeNull();
    fireEvent.click(view.querySelector(".ev-view-s")!);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("shows no counter or arrows for a single picture", () => {
    show(["https://x.test/a.jpg"]);
    fireEvent.click(screen.getByRole("button", { name: u("epOpen") }));
    expect(document.querySelector(".ev-view-pos, .ev-view-go")).toBeNull();
  });
});
