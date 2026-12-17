import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import Paging from "./Paging";

it("renders page controls as buttons that report the chosen page", () => {
  const onClick = vi.fn();
  const { container } = render(<Paging pageInfo={{ page: 2, pageSize: 10, total: 30 }} onClick={onClick} />);

  const buttons = screen.getAllByRole("button");
  expect(buttons.map((b) => b.textContent)).toEqual(["previous", "1", "2", "3", "next", "View All"]);
  for (const button of buttons) expect(button).toHaveAttribute("type", "button");
  expect(container.querySelector("a")).toBeNull();
  expect(screen.getByRole("button", { name: "2" })).toHaveClass("active");

  fireEvent.click(screen.getByRole("button", { name: "previous" }));
  fireEvent.click(screen.getByRole("button", { name: "3" }));
  fireEvent.click(screen.getByRole("button", { name: "next" }));
  fireEvent.click(screen.getByRole("button", { name: "View All" }));
  expect(onClick.mock.calls).toEqual([[1], [3], [3], [0]]);
});

it("renders View Less when all rows are shown", () => {
  const onClick = vi.fn();
  render(<Paging pageInfo={{ page: 0, pageSize: 10, total: 30 }} onClick={onClick} />);
  fireEvent.click(screen.getByRole("button", { name: "View Less" }));
  expect(onClick).toHaveBeenCalledWith(-1);
});
