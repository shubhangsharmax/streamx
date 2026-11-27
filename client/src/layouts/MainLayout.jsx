import { Suspense, useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import PwaTools from "../components/PwaTools";
import { PageLoader } from "../components/Loader";

export default function MainLayout() {
  const location = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  }, [location.pathname]);

  return (
    <div className="app-shell">
      <Navbar />
      <main className="app-main" id="main-content">
        <Suspense fallback={<PageLoader label="Loading…" />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      <PwaTools />
    </div>
  );
}
