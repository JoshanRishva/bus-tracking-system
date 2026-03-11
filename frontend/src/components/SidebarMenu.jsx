import { X } from "lucide-react";

export default function SidebarMenu({
  open,
  onClose,
  onAccount,
  onBookmarks,
  onOperatorMode,
  onHelp,
  onSignOut,
  isOperator,
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50">
      {/* Overlay */}
      <div
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
      />

      {/* Drawer */}
      <div className="absolute left-0 top-0 h-full w-80 max-w-[85vw] bg-white shadow-xl">

        {/* Header */}
        <div className="flex items-center justify-between bg-orange-500 px-4 py-4 text-white">
          <div>
            <div className="text-lg font-semibold">Dashboard Menu</div>
            <div className="text-sm text-orange-100">Quick access</div>
          </div>

          <button
            onClick={onClose}
            className="rounded p-1 hover:bg-white/20"
          >
            <X size={24} />
          </button>
        </div>

        {/* Menu Items */}
        <div className="py-2">

          <button
            onClick={onAccount}
            className="w-full border-b px-4 py-4 text-left text-gray-800 hover:bg-orange-50"
          >
            Account Details
          </button>

          <button
            onClick={onBookmarks}
            className="w-full border-b px-4 py-4 text-left text-gray-800 hover:bg-orange-50"
          >
            Bookmarks
          </button>

          {/* Operator only */}
          {isOperator && (
            <button
              onClick={onOperatorMode}
              className="w-full border-b px-4 py-4 text-left text-gray-800 hover:bg-orange-50"
            >
              Operator Mode
            </button>
          )}

          <button
            onClick={onHelp}
            className="w-full border-b px-4 py-4 text-left text-gray-800 hover:bg-orange-50"
          >
            Help & Support
          </button>

          <button
            onClick={onSignOut}
            className="w-full px-4 py-4 text-left text-red-600 hover:bg-red-50"
          >
            Sign Out
          </button>

        </div>
      </div>
    </div>
  );
}