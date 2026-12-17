import React, { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import Select from "./Select";

const options = [
  { value: 1, label: "Female" },
  { value: 2, label: "Male" },
  { value: 3, label: "Other" },
];

function openMenu(input) {
  fireEvent.keyDown(input, { key: "ArrowDown", keyCode: 40 });
}

// Keeps `value` in state like the real callers, so the rendered values follow onChange.
function Controlled({ onChange, initial = null, ...props }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="test-select">Choice</label>
      <Select
        inputId="test-select"
        options={options}
        value={value}
        onChange={(next, meta) => {
          onChange(next, meta);
          setValue(next);
        }}
        {...props}
      />
    </>
  );
}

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

  openMenu(input);
  fireEvent.click(screen.getByText("Male"));

  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange.mock.calls[0][0]).toEqual(options[1]);
  expect(container.querySelector(".cedcd-select__single-value")).toHaveTextContent("Male");
});

it("exposes the cedcd-select__ class hooks on every part", () => {
  const { container } = render(<Controlled onChange={vi.fn()} placeholder="Pick one" isMulti initial={[options[0]]} />);
  const hooks = (part) => container.querySelectorAll(`.cedcd-select__${part}`).length;

  for (const part of [
    "control",
    "value-container",
    "indicators",
    "indicator-separator",
    "dropdown-indicator",
    "clear-indicator",
    "multi-value",
    "multi-value__label",
    "multi-value__remove",
    "input-container",
  ]) {
    expect(hooks(part), part).toBeGreaterThan(0);
  }

  openMenu(screen.getByLabelText("Choice"));
  expect(hooks("menu")).toBe(1);
  expect(hooks("menu-list")).toBe(1);
  expect(hooks("option")).toBe(2);
  expect(container.querySelector(".cedcd-select__option--is-focused")).toHaveTextContent("Male");
});

it("shows the placeholder through the cedcd-select__placeholder hook", () => {
  const { container } = render(<Controlled onChange={vi.fn()} placeholder="Pick one" />);
  expect(container.querySelector(".cedcd-select__placeholder")).toHaveTextContent("Pick one");
});

it("passes the selected option, then null when a clearable single select is cleared", () => {
  const onChange = vi.fn();
  const { container } = render(<Controlled onChange={onChange} isClearable />);

  openMenu(screen.getByLabelText("Choice"));
  fireEvent.click(screen.getByText("Other"));
  expect(onChange).toHaveBeenLastCalledWith(options[2], expect.objectContaining({ action: "select-option" }));

  fireEvent.mouseDown(container.querySelector(".cedcd-select__clear-indicator"), { button: 0 });
  expect(onChange).toHaveBeenLastCalledWith(null, expect.objectContaining({ action: "clear" }));
  expect(container.querySelector(".cedcd-select__single-value")).toBeNull();
});

it("isMulti: adds options, removes one, and clears to an empty array", () => {
  const onChange = vi.fn();
  const { container } = render(<Controlled onChange={onChange} isMulti initial={[]} />);
  const input = screen.getByLabelText("Choice");

  openMenu(input);
  fireEvent.click(screen.getByText("Female"));
  openMenu(input);
  fireEvent.click(screen.getByText("Other"));
  expect(onChange).toHaveBeenLastCalledWith([options[0], options[2]], expect.objectContaining({ action: "select-option" }));
  expect([...container.querySelectorAll(".cedcd-select__multi-value__label")].map((e) => e.textContent)).toEqual([
    "Female",
    "Other",
  ]);

  fireEvent.click(screen.getByRole("button", { name: "Remove Female" }));
  expect(onChange).toHaveBeenLastCalledWith([options[2]], expect.objectContaining({ action: "remove-value" }));

  // react-select 5 passes [] (never null) when an isMulti control is emptied.
  fireEvent.click(screen.getByRole("button", { name: "Remove Other" }));
  expect(onChange).toHaveBeenLastCalledWith([], expect.objectContaining({ action: "remove-value" }));

  openMenu(input);
  fireEvent.click(screen.getByText("Male"));
  fireEvent.mouseDown(container.querySelector(".cedcd-select__clear-indicator"), { button: 0 });
  expect(onChange).toHaveBeenLastCalledWith([], expect.objectContaining({ action: "clear" }));
  expect(container.querySelector(".cedcd-select__multi-value")).toBeNull();
});

it("removes the last multi value with Backspace", () => {
  const onChange = vi.fn();
  render(<Controlled onChange={onChange} isMulti initial={[options[0], options[1]]} />);
  const input = screen.getByLabelText("Choice");

  fireEvent.keyDown(input, { key: "Backspace", keyCode: 8 });
  expect(onChange).toHaveBeenLastCalledWith([options[0]], expect.objectContaining({ action: "pop-value" }));
});

it("keeps the control disabled with isDisabled", () => {
  const { container } = render(<Controlled onChange={vi.fn()} isDisabled />);
  expect(container.querySelector(".cedcd-select__control--is-disabled")).toBeInTheDocument();
  expect(screen.getByLabelText("Choice")).toBeDisabled();
});

it("submits the selected values through hidden inputs named after `name`", () => {
  const { container } = render(<Controlled onChange={vi.fn()} name="owners" isMulti initial={[options[0], options[2]]} />);
  expect([...container.querySelectorAll('input[type="hidden"][name="owners"]')].map((e) => e.value)).toEqual(["1", "3"]);
});
