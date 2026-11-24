import { NavLink, Outlet } from "react-router-dom";
import Navbar from "../components/Navbar";
import { ChartIcon, FilmIcon, GridIcon, ShieldIcon, UploadIcon } from "../components/Icons";

const NAV = [
  { to: "/admin", label: "Overview", icon: GridIcon, end: true },
  { to: "/admin/videos", label: "Videos", icon: FilmIcon },
  { to: "/admin/upload", label: "Upload", icon: UploadIcon },
  { to: "/admin/analytics", label: "QoE analytics", icon: ChartIcon },
];

export default function AdminLayout() {
  return (
    <div className="app-shell">
      <Navbar />
      <div className="admin-shell">
        <aside className="admin-sidebar">
          <div className="admin-sidebar__brand">
            <ShieldIcon width={18} height={18} />
            <div>
              <strong>Admin console</strong>
              <span>StreamX v1.0</span>
            </div>
          </div>

          <nav aria-label="Admin navigation">
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end}>
                <Icon width={18} height={18} />
                {label}
              </NavLink>
            ))}
          </nav>

          <p className="admin-sidebar__note">
            Only accounts with the <strong>admin</strong> role can access this console.
          </p>
        </aside>

        <main className="admin-main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
