export default function StatusTag({ label, tone }: { label: string; tone: string }) {
  return (
    <span className="ad-tag" data-tone={tone}>
      {label}
    </span>
  );
}
