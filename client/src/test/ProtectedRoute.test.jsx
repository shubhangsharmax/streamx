import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AdminRoute, ProtectedRoute } from "../components/ProtectedRoute";
import { useAuth } from "../context/AuthContext";

vi.mock("../context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

const mockAuth = (overrides = {}) => {
  useAuth.mockReturnValue({
    isAuthenticated: false,
    isAdmin: false,
    booting: false,
    ...overrides,
  });
};

function renderProtected() {
  return render(
    <MemoryRouter initialEntries={["/profile"]}>
      <Routes>
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <div>Private profile</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>Login page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

function renderAdmin() {
  return render(
    <MemoryRouter initialEntries={["/admin"]}>
      <Routes>
        <Route
          path="/admin"
          element={
            <AdminRoute>
              <div>Admin panel</div>
            </AdminRoute>
          }
        />
        <Route path="/login" element={<div>Login page</div>} />
        <Route path="/forbidden" element={<div>Forbidden page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  useAuth.mockReset();
});

describe("ProtectedRoute", () => {
  it("shows a loader while the session is restored", () => {
    mockAuth({ booting: true });
    renderProtected();
    expect(screen.getByText(/checking your session/i)).toBeInTheDocument();
  });

  it("redirects anonymous visitors to login", () => {
    mockAuth();
    renderProtected();
    expect(screen.getByText("Login page")).toBeInTheDocument();
  });

  it("renders the route for signed-in users", () => {
    mockAuth({ isAuthenticated: true });
    renderProtected();
    expect(screen.getByText("Private profile")).toBeInTheDocument();
  });
});

describe("AdminRoute", () => {
  it("redirects unauthenticated users to login", () => {
    mockAuth();
    renderAdmin();
    expect(screen.getByText("Login page")).toBeInTheDocument();
  });

  it("redirects non-admin users to the forbidden page", () => {
    mockAuth({ isAuthenticated: true, isAdmin: false });
    renderAdmin();
    expect(screen.getByText("Forbidden page")).toBeInTheDocument();
  });

  it("renders the admin panel for administrators", () => {
    mockAuth({ isAuthenticated: true, isAdmin: true });
    renderAdmin();
    expect(screen.getByText("Admin panel")).toBeInTheDocument();
  });
});
