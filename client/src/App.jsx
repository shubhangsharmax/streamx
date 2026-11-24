import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import ErrorBoundary from "./components/ErrorBoundary";
import MainLayout from "./layouts/MainLayout";
import AdminLayout from "./layouts/AdminLayout";
import { AdminRoute, ProtectedRoute } from "./components/ProtectedRoute";

import Home from "./pages/Home";
import Browse from "./pages/Browse";
import SearchPage from "./pages/SearchPage";
import VideoDetails from "./pages/VideoDetails";
import Watch from "./pages/Watch";
import Login from "./pages/Login";
import Register from "./pages/Register";
import VerifyOtp from "./pages/VerifyOtp";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Profile from "./pages/Profile";
import MyList from "./pages/MyList";
import History from "./pages/History";
import { Changelog, Forbidden, NotFound } from "./pages/StaticPages";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminVideos from "./pages/admin/AdminVideos";
import AdminUpload from "./pages/admin/AdminUpload";
import AdminAnalytics from "./pages/admin/AdminAnalytics";

function App() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
        <AuthProvider>
          <ToastProvider>
            <Routes>
              <Route element={<MainLayout />}>
                <Route index element={<Home />} />
                <Route path="movies" element={<Browse type="movie" />} />
                <Route path="series" element={<Browse type="series" />} />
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
              </Route>
            </Routes>
          </ToastProvider>
        </AuthProvider>
      </ErrorBoundary>
    </BrowserRouter>
  );
}

export default App;
