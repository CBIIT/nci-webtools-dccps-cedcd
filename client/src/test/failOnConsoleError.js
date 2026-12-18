// Call at the top of a describe block: the block's tests fail if React (or anything else) logs a
// console.error, such as a findDOMNode, ref or act warning, while a widget opens or closes.
export function failOnConsoleError() {
  let consoleError;
  beforeEach(() => {
    consoleError = vi.spyOn(console, "error");
  });
  afterEach(() => {
    const calls = consoleError.mock.calls;
    consoleError.mockRestore();
    expect(calls, "console.error calls").toEqual([]);
  });
}
