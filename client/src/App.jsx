import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { ThemeProvider } from "./context/ThemeContext";
import { ProfileProvider } from "./context/ProfileContext";
import ErrorBoundary from "./components/ErrorBoundary";
import { PageLoader } from "./components/Loader";
import MainLayout from "./layouts/MainLayout";
import AdminLayout from "./layouts/AdminLayout";
import { AdminRoute, ProtectedRoute } from "./components/ProtectedRoute";

// The entry page ships with the initial bundle; every other route is split so
// the player (and hls.js) only downloads when someone actually watches a title.
import Home from "./pages/Home";

const Browse = lazy(() => import("./pages/Browse"));
const Genres = lazy(() => import("./pages/Genres"));
const SearchPage = lazy(() => import("./pages/SearchPage"));
const VideoDetails = lazy(() => import("./pages/VideoDetails"));
const Watch = lazy(() => import("./pages/Watch"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const VerifyOtp = lazy(() => import("./pages/VerifyOtp"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Profile = lazy(() => import("./pages/Profile"));
const Profiles = lazy(() => import("./pages/Profiles"));
const MyList = lazy(() => import("./pages/MyList"));
const History = lazy(() => import("./pages/History"));
const Changelog = lazy(() =>
  import("./pages/StaticPages").then((module) => ({ default: module.Changelog }))
);
const Forbidden = lazy(() =>
  import("./pages/StaticPages").then((module) => ({ default: module.Forbidden }))
);
const NotFound = lazy(() =>
  import("./pages/StaticPages").then((module) => ({ default: module.NotFound }))
);
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const AdminVideos = lazy(() => import("./pages/admin/AdminVideos"));
const AdminUpload = lazy(() => import("./pages/admin/AdminUpload"));
const AdminAnalytics = lazy(() => import("./pages/admin/AdminAnalytics"));
const AdminUsers = lazy(() => import("./pages/admin/AdminUsers"));

function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <ErrorBoundary>
          <AuthProvider>
            <ToastProvider>
              <ProfileProvider>
              {/* Root boundary covers the auth screens, which render outside
                  the main layout. The layouts add their own boundary so the
                  navigation chrome never flashes away on a route change. */}
              <Suspense fallback={<PageLoader label="Loading…" />}>
              <Routes>
                <Route element={<MainLayout />}>
                  <Route index element={<Home />} />
                  <Route path="movies" element={<Browse type="movie" />} />
                  <Route path="series" element={<Browse type="series" />} />
                  <Route path="genres" element={<Genres />} />
                  <Route path="search" element={<SearchPage />} />
                  <Route path="title/:id" element={<VideoDetails />} />
                  <Route path="watch/:id" element={<Watch />} />
                  <Route
                    path="my-list"
                    element={
                      <ProtectedRoute>
                        <MyList />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="profile"
                    element={
                      <ProtectedRoute>
                        <Profile />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="profiles"
                    element={
                      <ProtectedRoute>
                        <Profiles />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="history"
                    element={
                      <ProtectedRoute>
                        <History />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="forbidden" element={<Forbidden />} />
                  <Route path="changelog" element={<Changelog />} />
                  <Route path="*" element={<NotFound />} />
                </Route>

                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/verify-otp" element={<VerifyOtp />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />

                <Route
                  path="/admin"
                  element={
                    <AdminRoute>
                      <AdminLayout />
                    </AdminRoute>
                  }
                >
                  <Route index element={<AdminDashboard />} />
                  <Route path="videos" element={<AdminVideos />} />
                  <Route path="upload" element={<AdminUpload />} />
                  <Route path="analytics" element={<AdminAnalytics />} />
                  <Route path="users" element={<AdminUsers />} />
                </Route>
              </Routes>
              </Suspense>
              </ProfileProvider>
            </ToastProvider>
          </AuthProvider>
        </ErrorBoundary>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
