import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EducationSalesAssistant } from "@/components/EducationSalesAssistant";

describe("EducationSalesAssistant", () => {
  it("opens and closes the admissions assistant from the floating button", () => {
    render(<EducationSalesAssistant />);

    const launcher = screen.getByRole("button", { name: "Toggle admissions assistant" });
    fireEvent.click(launcher);

    expect(screen.getByRole("dialog", { name: "EDFIEND admissions assistant" })).toBeInTheDocument();
    expect(screen.getByTitle("EDFIEND admissions assistant conversation")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close admissions assistant" }));
    expect(screen.queryByRole("dialog", { name: "EDFIEND admissions assistant" })).not.toBeInTheDocument();
  });

  it("keeps an accessible new-tab fallback for restricted embeds", () => {
    render(<EducationSalesAssistant />);
    fireEvent.click(screen.getByRole("button", { name: "Toggle admissions assistant" }));

    const externalLink = screen.getByRole("link", { name: "Open assistant in a new tab" });
    expect(externalLink).toHaveAttribute("target", "_blank");
    expect(externalLink).toHaveAttribute("rel", "noreferrer");
  });
});
