export function getResponseForAirtimeAndData(response: string): string | undefined {
  switch (response) {
    case "no amount":
      return "no amount";
    case "no phone number":
      return "no phone number";
    case "no network":
      return "no network";
    default:
      break;
  }
}
