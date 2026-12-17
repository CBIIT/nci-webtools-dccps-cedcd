import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import Select from "./Select";

const options = [
  { value: 1, label: "Female" },
  { value: 2, label: "Male" },
];

it("links the input to its label and reports selections", () => {
  const onChange = vi.fn();
  const { container } = render(
    <>
      <label htmlFor="gender-select">Gender</label>
      <Select inputId="gender-select" options={options} onChange={onChange} />
    </>,
  );

  const input = screen.getByLabelText("Gender");
  expect(input).toHaveAttribute("id", "gender-select");
  expect(container.querySelector(".cedcd-select__control")).toBeInTheDocument();

  fireEvent.keyDown(input, { key: "ArrowDown", keyCode: 40 });
  fireEvent.click(screen.getByText("Male"));

  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange.mock.calls[0][0]).toEqual(options[1]);
  expect(container.querySelector(".cedcd-select__single-value")).toHaveTextContent("Male");
});
