import { describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { render, screen } from "@testing-library/react";
import { PublishedDialog } from "../UploadOverlays";
import { tu } from "../../text/upload";

const show = (isEditPub: boolean) =>
  render(
    <MemoryRouter>
      <PublishedDialog
        cover=""
        title="Poster"
        workHref="/showcase/w1"
        isEditPub={isEditPub}
        onAgain={vi.fn()}
      />
    </MemoryRouter>,
  );

describe("PublishedDialog", () => {
  it.each([true, false])(
    "has the eye to the work and a way to Showcase (edit: %s)",
    (edit) => {
      show(edit);
      const eye = screen.getByRole("link", { name: tu("ovView") });
      expect(eye.getAttribute("href")).toBe("/showcase/w1");
      expect(eye.textContent).toBe("");
      expect(
        screen
          .getByRole("link", { name: tu("ovShowcase") })
          .getAttribute("href"),
      ).toBe("/");
    },
  );
});
