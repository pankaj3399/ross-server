interface JobTimestampsProps {
  createdAt?: string | null;
  updatedAt?: string | null;
}

const format = (value?: string | null) => {
  const date = value ? new Date(value) : null;
  return date && !isNaN(date.getTime())
    ? date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
    : "—";
};

export default function JobTimestamps({ createdAt, updatedAt }: JobTimestampsProps) {
  return (
    <p className="text-xs text-muted-foreground mt-2">
      Started {format(createdAt)} · Last updated {format(updatedAt)}
    </p>
  );
}
