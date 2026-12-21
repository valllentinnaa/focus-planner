import AsyncStorage from "@react-native-async-storage/async-storage";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { CheckinDateLine } from "@/components/checkin/checkin-date-line";
import { useCheckinsBetween } from "@/data/checkins";
import { useMates } from "@/data/connections";
import { renderScreen } from "./test-utils";

jest.mock("@/data/checkins", () => ({ togetherAvailable: true, useCheckinsBetween: jest.fn() }));
jest.mock("@/data/connections", () => ({ useMates: jest.fn() }));

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  (useMates as jest.Mock).mockReturnValue([{ user_id: "a", name: "Ana" }, { user_id: "b", name: "Mira" }]);
  (useCheckinsBetween as jest.Mock).mockReturnValue({ checkins: [], loading: false });
});

describe("Plan your check-in together (week page)", () => {
  test("in the check-in week: suggests friends; Add makes a task and the line goes", async () => {
    const onAdd = jest.fn();
    await renderScreen(<CheckinDateLine weekStart="2026-11-23" onAdd={onAdd} />);
    expect(await screen.findByText(/Plan your November check-in with Ana or Mira/)).toBeTruthy();
    fireEvent.press(screen.getByText("Add"));
    expect(onAdd).toHaveBeenCalledWith("November check-in with Ana or Mira");
    await waitFor(() => expect(screen.queryByText(/Plan your November/)).toBeNull());
    expect(await AsyncStorage.getItem("fp.checkinDate.2026-11-01")).toBe("1");
  });

  test("not in a mid-month week, not once checked in, not without friends", async () => {
    await renderScreen(<CheckinDateLine weekStart="2026-12-14" onAdd={jest.fn()} />);
    expect(screen.queryByText(/Plan your/)).toBeNull();

    (useCheckinsBetween as jest.Mock).mockReturnValue({ checkins: [{ done_at: "2026-11-30T10:00:00Z" }], loading: false });
    await renderScreen(<CheckinDateLine weekStart="2026-11-23" onAdd={jest.fn()} />);
    expect(screen.queryByText(/Plan your/)).toBeNull();

    (useCheckinsBetween as jest.Mock).mockReturnValue({ checkins: [], loading: false });
    (useMates as jest.Mock).mockReturnValue([]);
    await renderScreen(<CheckinDateLine weekStart="2026-11-23" onAdd={jest.fn()} />);
    expect(screen.queryByText(/Plan your/)).toBeNull();
  });
});
