import { X, User, Bookmark, Settings, HelpCircle, LogOut, MapPin, Route, Hash, Check } from "lucide-react";

export default function SidebarMenu({
  open,
  onClose,
  onAccount,
  onBookmarks,
  onOperatorMode,
  onHelp,
  onSignOut,
  onChangeCity,
  isOperator,
  searchMode,
  onSearchModeChange,
}) {
  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/40"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed top-0 left-0 z-50 h-full w-72 bg-white shadow-xl transition-transform duration-300 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="text-xl font-bold text-orange-500">Menu</h2>
          <button
            onClick={onClose}
            className="rounded-md p-2 hover:bg-gray-100"
          >
            <X size={22} className="text-gray-700" />
          </button>
        </div>

        <div className="p-4 space-y-2">
          <button
            onClick={onAccount}
            className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left text-gray-700 hover:bg-orange-50"
          >
            <User size={18} />
            <span>Account</span>
          </button>

          <button
            onClick={onBookmarks}
            className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left text-gray-700 hover:bg-orange-50"
          >
            <Bookmark size={18} />
            <span>Bookmarks</span>
          </button>

          <button
            onClick={onChangeCity}
            className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left text-gray-700 hover:bg-orange-50"
          >
            <MapPin size={18} />
            <span>Change City</span>
          </button>

          {isOperator && (
            <button
              onClick={onOperatorMode}
              className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left text-gray-700 hover:bg-orange-50"
            >
              <Settings size={18} />
              <span>Operator Mode</span>
            </button>
          )}

          <div className="pt-2">
            <p className="px-4 pb-1 text-xs font-semibold uppercase tracking-wide text-gray-400">
              Search Mode
            </p>

            <button
              onClick={() => { onSearchModeChange("route"); onClose(); }}
              className={`flex w-full items-center justify-between rounded-lg px-4 py-3 text-left hover:bg-orange-50 ${
                searchMode === "route"
                  ? "bg-orange-50 text-orange-700"
                  : "text-gray-700"
              }`}
            >
              <div className="flex items-center gap-3">
                <Route size={18} />
                <span>By Route</span>
              </div>
              {searchMode === "route" && (
                <Check size={15} className="text-orange-500" />
              )}
            </button>

            <button
              onClick={() => { onSearchModeChange("id"); onClose(); }}
              className={`flex w-full items-center justify-between rounded-lg px-4 py-3 text-left hover:bg-orange-50 ${
                searchMode === "id"
                  ? "bg-orange-50 text-orange-700"
                  : "text-gray-700"
              }`}
            >
              <div className="flex items-center gap-3">
                <Hash size={18} />
                <span>By ID / Stop</span>
              </div>
              {searchMode === "id" && (
                <Check size={15} className="text-orange-500" />
              )}
            </button>
          </div>

          <button
            onClick={onHelp}
            className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left text-gray-700 hover:bg-orange-50"
          >
            <HelpCircle size={18} />
            <span>Help</span>
          </button>

          <button
            onClick={onSignOut}
            className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left text-red-600 hover:bg-red-50"
          >
            <LogOut size={18} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}