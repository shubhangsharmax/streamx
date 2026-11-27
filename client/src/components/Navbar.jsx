import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useProfiles } from "../context/ProfileContext";
import ThemeToggle from "./ThemeToggle";
import Logo from "./Logo";
import ProfileAvatar from "./ProfileAvatar";
import ProfileSwitcher from "./ProfileSwitcher";
import {
  ChevronRight,
  CloseIcon,
  LogoutIcon,
  MenuIcon,
  SearchIcon,
  ShieldIcon,
  SunIcon,
  UserIcon,
  ClockIcon,
  HeartIcon,
  UsersIcon,
} from "./Icons";

export default function Navbar() {
  const { user, isAdmin, logout, booting } = useAuth();
  const { profiles, activeProfile } = useProfiles();
  const navigate = useNavigate();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const searchRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Closing the menus on navigation keeps the layout predictable; this is an
  // external-system synchronisation (the router location), not derived state.
  useEffect(() => {
    setMobileOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (searchOpen && searchRef.current) searchRef.current.focus();
  }, [searchOpen]);

  // Lock page scrolling and allow Escape to dismiss the mobile drawer.
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  useEffect(() => {
    const onClick = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const submitSearch = (event) => {
    event.preventDefault();
    const query = term.trim();
    if (!query) return;
    navigate(`/search?q=${encodeURIComponent(query)}`);
    setSearchOpen(false);
    setTerm("");
  };

  const handleLogout = async () => {
    await logout();
    setProfileOpen(false);
    navigate("/");
  };

  return (
    <>
      <header className={`navbar ${scrolled ? "navbar--scrolled" : ""}`}>
      <div className="navbar__inner">
        <div className="navbar__left">
          <button
            type="button"
            className="icon-button navbar__menu-button"
            aria-label="Open navigation menu"
            onClick={() => setMobileOpen(true)}
          >
            <MenuIcon />
          </button>

          <Logo />

          <nav className="navbar__links" aria-label="Primary">
            <NavLink to="/" end>
              Home
            </NavLink>
            <NavLink to="/movies">Movies</NavLink>
            <NavLink to="/series">Series</NavLink>
            <NavLink to="/genres">Genres</NavLink>
            <NavLink to="/search">Search</NavLink>
            {user && <NavLink to="/my-list">My List</NavLink>}
          </nav>
        </div>

        <div className="navbar__right">
          <form
            className={`nav-search ${searchOpen ? "nav-search--open" : ""}`}
            onSubmit={submitSearch}
            role="search"
          >
            <button
              type="button"
              className="icon-button"
              aria-label={searchOpen ? "Close search" : "Search StreamX"}
              onClick={() => setSearchOpen((value) => !value)}
            >
              {searchOpen ? <CloseIcon /> : <SearchIcon />}
            </button>
            <input
              ref={searchRef}
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Titles, genres, people…"
              aria-label="Search titles"
              tabIndex={searchOpen ? 0 : -1}
            />
            {searchOpen && (
              <button type="submit" className="nav-search__submit" aria-label="Submit search">
                <ChevronRight width={16} height={16} />
              </button>
            )}
          </form>

          <ThemeToggle />

          {booting ? (
            <span className="navbar__avatar-skeleton" />
          ) : user ? (
            <div className="profile" ref={profileRef}>
              <button
                type="button"
                className="profile__button"
                onClick={() => setProfileOpen((value) => !value)}
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                title={activeProfile ? `Profile: ${activeProfile.name}` : "Account menu"}
              >
                {activeProfile ? (
                  <ProfileAvatar profile={activeProfile} size="sm" />
                ) : (
                  <span className="avatar">
                    {user.profileImage ? (
                      <img src={user.profileImage} alt="" />
                    ) : (
                      (user.name || "S").slice(0, 1).toUpperCase()
                    )}
                  </span>
                )}
                <ChevronRight width={14} height={14} className="profile__chevron" />
              </button>

              {profileOpen && (
                <div className="profile__menu" role="menu">
                  <div className="profile__identity">
                    <strong>{user.name}</strong>
                    <span>{user.email}</span>
                  </div>
                  {profiles.length > 1 && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileOpen(false);
                        setSwitcherOpen(true);
                      }}
                    >
                      <UsersIcon width={17} height={17} /> Switch profile
                      {activeProfile && <span className="profile__menu-hint">{activeProfile.name}</span>}
                    </button>
                  )}
                  <Link to="/profiles" role="menuitem">
                    <UsersIcon width={17} height={17} /> Manage profiles
                  </Link>
                  <Link to="/profile" role="menuitem">
                    <UserIcon width={17} height={17} /> Profile
                  </Link>
                  <Link to="/profile#appearance" role="menuitem">
                    <SunIcon width={17} height={17} /> Appearance
                  </Link>
                  <Link to="/my-list" role="menuitem">
                    <HeartIcon width={17} height={17} /> My List
                  </Link>
                  <Link to="/history" role="menuitem">
                    <ClockIcon width={17} height={17} /> Watch history
                  </Link>
                  {isAdmin && (
                    <Link to="/admin" role="menuitem">
                      <ShieldIcon width={17} height={17} /> Admin dashboard
                    </Link>
                  )}
                  <button type="button" role="menuitem" onClick={handleLogout}>
                    <LogoutIcon width={17} height={17} /> Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="navbar__auth">
              <Link to="/login" className="button button--ghost button--sm">
                Sign in
              </Link>
              <Link to="/register" className="button button--primary button--sm">
                Join free
              </Link>
            </div>
          )}
        </div>
      </div>
      </header>

      {mobileOpen && (
        <div className="mobile-drawer">
          <div className="mobile-drawer__head">
            <Logo />
            <div className="mobile-drawer__actions">
              <ThemeToggle />
              <button type="button" className="icon-button" onClick={() => setMobileOpen(false)} aria-label="Close menu">
                <CloseIcon />
              </button>
            </div>
          </div>
          <nav className="mobile-drawer__links" aria-label="Mobile">
            <NavLink to="/" end onClick={() => setMobileOpen(false)}>Home</NavLink>
            <NavLink to="/movies" onClick={() => setMobileOpen(false)}>Movies</NavLink>
            <NavLink to="/series" onClick={() => setMobileOpen(false)}>Series</NavLink>
            <NavLink to="/genres" onClick={() => setMobileOpen(false)}>Genres</NavLink>
            <NavLink to="/search" onClick={() => setMobileOpen(false)}>Search</NavLink>
            {user && <NavLink to="/my-list" onClick={() => setMobileOpen(false)}>My List</NavLink>}
            {user && <NavLink to="/profiles" onClick={() => setMobileOpen(false)}>Viewer profiles</NavLink>}
            {user && <NavLink to="/history" onClick={() => setMobileOpen(false)}>Watch history</NavLink>}
            {isAdmin && <NavLink to="/admin" onClick={() => setMobileOpen(false)}>Admin dashboard</NavLink>}
            {!user && <NavLink to="/login" onClick={() => setMobileOpen(false)}>Sign in</NavLink>}
          </nav>
          {user && (
            <button type="button" className="button button--ghost mobile-drawer__logout" onClick={handleLogout}>
              <LogoutIcon width={17} height={17} /> Sign out
            </button>
          )}
        </div>
      )}

      {switcherOpen && <ProfileSwitcher onClose={() => setSwitcherOpen(false)} />}
    </>
  );
}
