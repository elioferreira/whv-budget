export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="whv-standalone-top min-h-dvh bg-zinc-950 text-zinc-100">
      {children}
    </div>
  );
}