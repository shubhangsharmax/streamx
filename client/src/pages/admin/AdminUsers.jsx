import { useEffect, useState } from "react";
import api, { getErrorMessage } from "../../lib/api";
import { useApi } from "../../hooks/useApi";
import { ErrorState, PageLoader, EmptyState } from "../../components/Loader";
import { useToast } from "../../context/ToastContext";
import { AlertIcon, RefreshIcon, ShieldIcon, UserIcon } from "../../components/Icons";

const ROLES = [
  { value: "", label: "All roles" },
  { value: "user", label: "Viewers" },
  { value: "admin", label: "Administrators" },
];

export default function AdminUsers() {
  const toast = useToast();
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const { data, loading, error, refetch } = useApi(
    () =>
      api
        .get("/admin/users", { params: { page, limit: 20, role: role || undefined, search: search || undefined } })
        .then((response) => response.data),
    [page, role, search]
  );

  const updateRole = async (user) => {
    const nextRole = user.role === "admin" ? "user" : "admin";
    setBusyId(user.id);
    try {
      await api.patch(`/admin/users/${user.id}`, { role: nextRole });
      toast.success(`${user.name} is now ${nextRole === "admin" ? "an administrator" : "a viewer"}`);
      refetch().catch(() => {});
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update the account"));
    } finally {
      setBusyId("");
    }
  };

  const users = data?.data || [];
  const pagination = data?.pagination;

  return (
    <div className="admin-page">
      <header className="admin-head">
        <div>
          <p className="eyebrow">PEOPLE</p>
          <h1>Accounts</h1>
          <p>Manage roles, verification and viewer profiles.</p>
        </div>
        <button type="button" className="button button--ghost button--sm" onClick={() => refetch().catch(() => {})} disabled={loading}>
          <RefreshIcon width={15} height={15} /> Refresh
        </button>
      </header>

      <div className="admin-toolbar">
        <label className="search-inline">
          <span className="sr-only">Search accounts</span>
          <input
            placeholder="Search by name or email…"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
        </label>
        <label className="select-field select-field--inline">
          <span>Role</span>
          <select
            value={role}
            onChange={(event) => {
              setRole(event.target.value);
              setPage(1);
            }}
          >
            {ROLES.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      </div>

      {loading && !data ? (
        <PageLoader label="Loading accounts…" />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : users.length === 0 ? (
        <EmptyState title="No accounts match this view" message="Try a different search or role filter." />
      ) : (
        <div className="table-wrap panel">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Account</th>
                <th>Verification</th>
                <th>Profiles</th>
                <th>Last seen</th>
                <th>Role</th>
                <th className="admin-table__actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>
                    <div className="table-title">
                      <span className="table-title__thumb">
                        <UserIcon width={16} height={16} />
                      </span>
                      <div>
                        <span className="table-title__name">{user.name}</span>
                        <span>{user.email}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    {user.isEmailVerified ? (
                      <span className="badge badge--success">Verified</span>
                    ) : (
                      <span className="badge badge--warn">Unverified</span>
                    )}
                  </td>
                  <td>
                    {user.profiles.length === 0 ? (
                      <span className="field__hint">None</span>
                    ) : (
                      <div className="user-profiles">
                        {user.profiles.map((profile) => (
                          <span key={profile.id} className="badge badge--outline">
                            {profile.name}
                            {profile.isKids ? " · kids" : ""}
                            {profile.maturityLimit !== "all" ? ` · ${profile.maturityLimit}` : ""}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td>
                    {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleDateString() : "—"}
                  </td>
                  <td>
                    {user.role === "admin" ? (
                      <span className="badge badge--info">
                        <ShieldIcon width={13} height={13} /> Admin
                      </span>
                    ) : (
                      <span className="badge badge--outline">Viewer</span>
                    )}
                  </td>
                  <td className="admin-table__actions">
                    <div className="table-actions">
                      <button
                        type="button"
                        className="button button--ghost button--sm"
                        onClick={() => updateRole(user)}
                        disabled={busyId === user.id}
                      >
                        {user.role === "admin" ? "Make viewer" : "Make admin"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pagination && pagination.pages > 1 && (
        <div className="pagination">
          <button
            type="button"
            className="button button--ghost button--sm"
            disabled={!pagination.hasPrev}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            Previous
          </button>
          <span>
            Page {pagination.page} of {pagination.pages}
          </span>
          <button
            type="button"
            className="button button--ghost button--sm"
            disabled={!pagination.hasNext}
            onClick={() => setPage((value) => value + 1)}
          >
            Next
          </button>
        </div>
      )}

      {error && (
        <div className="form-alert" role="alert">
          <AlertIcon width={18} height={18} />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
