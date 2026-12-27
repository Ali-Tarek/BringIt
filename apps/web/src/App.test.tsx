import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { AuthProvider } from "./features/auth/AuthProvider";
import i18n, { LANGUAGE_STORAGE_KEY } from "./i18n";

function renderApp(path = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("App language switcher", () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage("en");
    document.documentElement.lang = "en";
    document.documentElement.dir = "ltr";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (input: RequestInfo) => {
        const url = String(input);
        if (url.includes("/api/auth/refresh")) {
          return {
            ok: false,
            status: 401,
            json: async () => ({ error: { code: "INVALID_REFRESH_TOKEN" } }),
          };
        }
        if (url.includes("/api/countries")) {
          return {
            ok: true,
            json: async () => ({ countries: [] }),
          };
        }
        if (url.includes("/api/requests")) {
          return {
            ok: true,
            json: async () => ({
              requests: [],
              page: 1,
              pageSize: 3,
              total: 0,
              totalPages: 0,
            }),
          };
        }
        return {
          ok: true,
          json: async () => ({ status: "ok", db: "up" }),
        };
      }),
    );
  });

  it("renders English copy", async () => {
    renderApp();
    expect(
      await screen.findByText(
        "Customers in Egypt order products carried by travellers.",
      ),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
  });

  it("renders Arabic copy and sets rtl after switching", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: "Arabic" }));

    expect(
      await screen.findByText("يطلب العملاء في مصر منتجات يحملها المسافرون."),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("ar");
    expect(document.documentElement.dir).toBe("rtl");
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("ar");
  });

  it("renders the Arabic login page", async () => {
    const user = userEvent.setup();
    renderApp("/login");
    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Arabic" }));

    expect(
      await screen.findByRole("heading", { name: "تسجيل الدخول" }),
    ).toBeInTheDocument();
  });
});
