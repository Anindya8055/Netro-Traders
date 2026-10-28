export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-1 items-center justify-center overflow-hidden bg-muted/30 px-4">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 15% 20%, var(--primary) 0%, transparent 35%), radial-gradient(circle at 85% 80%, var(--primary) 0%, transparent 35%)",
          filter: "blur(80px)",
        }}
      />
      <div className="relative">{children}</div>
    </div>
  );
}
