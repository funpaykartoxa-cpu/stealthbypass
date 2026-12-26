import {
  TEST_STATUS_LABELS,
  type TestStatus,
} from "@/lib/test-types";

export function TestStatusBadge({ status }: { status: TestStatus }) {
  return (
    <span
      className={`admin-badge admin-badge--test admin-badge--test-${status.replaceAll(
        "_",
        "-",
      )}`}
    >
      {TEST_STATUS_LABELS[status]}
    </span>
  );
}
