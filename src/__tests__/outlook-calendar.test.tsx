import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AddEventSheet, RemoveEventDialog } from "@/components/calendar-write";

const mockCreate = jest.fn();
const mockDelete = jest.fn();
const mockConnect = jest.fn();
let mockAccounts: unknown[] = [];
jest.mock("expo-router", () => ({ useRouter: () => ({}), useLocalSearchParams: () => ({}) }));
jest.mock("@/data/calendar", () => {
  const real = jest.requireActual("@/data/calendar");
  return {
    ...real,
    useCalendarStatus: () => ({ accounts: mockAccounts, loading: false }),
    useCalendarOps: () => ({ createEvent: mockCreate, deleteEvent: mockDelete, connect: mockConnect }),
  };
});

const outlook = { id: "c2", email: "val@contoso.com", provider: "microsoft", canWrite: true, calendars: [{ id: "s2", connection_id: "c2", calendar_id: "AAMk=", summary: "Calendar", color: "#0078d4", enabled: true, writable: true }] };
const google = { id: "c1", email: "val@gmail.com", canWrite: true, calendars: [{ id: "s1", connection_id: "c1", calendar_id: "val@gmail.com", summary: "Val", color: "#33b679", enabled: true, writable: true }] };
const event = { key: "AAMk=|E1", title: "Standup", start: "2026-12-28T09:00:00Z", end: "2026-12-28T09:15:00Z", allDay: false, calendar: "Calendar", color: "#0078d4", link: null, label: "09:00" };

beforeEach(() => {
  jest.clearAllMocks();
  mockCreate.mockResolvedValue({ key: "AAMk=|E9" });
  mockDelete.mockResolvedValue(undefined);
});

describe("Outlook / Teams calendar", () => {
  test("adding to Outlook offers a Teams link and sends it", async () => {
    mockAccounts = [outlook];
    await render(<AddEventSheet initial={{ title: "Call", date: "2026-12-28", time: "10:00" }} onClose={() => undefined} />);
    expect(screen.getAllByText("Add to Outlook").length).toBe(2); // title + button
    await fireEvent.press(screen.getByText("+ Teams meeting link"));
    await fireEvent.press(screen.getAllByText("Add to Outlook")[1]!);
    await waitFor(() => expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ calendarSourceId: "s2", meet: true, time: "10:00" })));
  });

  test("with Google too, the sheet says 'your calendar' and Google keeps Meet", async () => {
    mockAccounts = [google, outlook];
    await render(<AddEventSheet initial={{ title: "Call", date: "2026-12-28" }} onClose={() => undefined} />);
    expect(screen.getByText("Add to your calendar")).toBeTruthy();
    expect(screen.getByText("+ Google Meet link")).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Calendar" }));
    expect(screen.getByText("+ Teams meeting link")).toBeTruthy();
  });

  test("deleting an Outlook event says Outlook", async () => {
    mockAccounts = [outlook];
    await render(<RemoveEventDialog event={{ ...event, account: "val@contoso.com", canEdit: true }} onHide={() => undefined} onClose={() => undefined} />);
    await fireEvent.press(screen.getByText("Delete in Outlook"));
    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith("AAMk=|E1"));
  });

  test("allowing edits on an Outlook account goes to Microsoft", async () => {
    mockAccounts = [{ ...outlook, canWrite: false }];
    await render(<RemoveEventDialog event={{ ...event, account: "val@contoso.com", canEdit: false }} onHide={() => undefined} onClose={() => undefined} />);
    expect(screen.getByText(/It stays in Outlook/)).toBeTruthy();
    await fireEvent.press(screen.getByText("Allow edits for val@contoso.com →"));
    expect(mockConnect).toHaveBeenCalledWith(expect.objectContaining({ write: true, email: "val@contoso.com", provider: "microsoft" }));
  });

  test("old servers (no provider) stay Google", async () => {
    mockAccounts = [google];
    await render(<AddEventSheet initial={{ title: "Call", date: "2026-12-28" }} onClose={() => undefined} />);
    expect(screen.getAllByText("Add to Google Calendar").length).toBe(2);
  });
});
