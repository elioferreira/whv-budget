export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative min-h-dvh bg-[#07090c] text-zinc-100">
      {/* Degradê ambiente leve */}
      <div className="pointer-events-none fixed inset-0">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(70% 50% at 50% 0%, rgba(14,165,233,0.14) 0%, rgba(0,0,0,0) 65%), radial-gradient(50% 45% at 85% 25%, rgba(16,185,129,0.10) 0%, rgba(0,0,0,0) 60%), radial-gradient(50% 45% at 15% 75%, rgba(59,130,246,0.10) 0%, rgba(0,0,0,0) 60%)",
          }}
        />
      </div>
      <div className="relative z-10">{children}</div>
    </div>
  );
}