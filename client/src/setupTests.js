import "@testing-library/jest-dom";

// react-user-tour's scroll-to dependency only resolves via the package "browser" field, which Node ignores
vi.mock("react-user-tour", () => ({ default: () => null }));
