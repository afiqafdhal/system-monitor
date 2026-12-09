export function formatEventTime(value) {

  if (!value || !Number.isFinite(Date.parse(value))) {
    return "Unavailable";
  }

  return new Date(value).toLocaleString("en-MY", {
    timeZone: "Asia/Kuala_Lumpur"
  });
}
