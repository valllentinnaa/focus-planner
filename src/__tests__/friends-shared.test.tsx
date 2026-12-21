import AsyncStorage from "@react-native-async-storage/async-storage";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { FriendsSharedLine } from "@/components/checkin/friends-shared";
import { useMatesCheckins } from "@/data/checkins";
import { renderScreen } from "./test-utils";

jest.mock("@/data/checkins", () => ({ togetherAvailable: true, useMatesCheckins: jest.fn() }));

const cheer = jest.fn();
const ana = {
  id: "k1", user_id: "a", name: "Ana", went_well: null, felt_heavy: null, try_next: null, note: "Lovely month",
  went_well_audio: null, felt_heavy_audio: null, try_next_audio: null, cheers: 1, cheered: false,
  card: { twelveWeeks: { percent: 40, done: 2, total: 5 }, doneCount: 31, areas: [{ label: "Work life", done: 9, total: 12 }] },
};

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  (useMatesCheckins as jest.Mock).mockImplementation((month: string) => ({
    checkins: month === "2026-11-01" ? [ana] : [{ ...ana, id: "k2", name: "Bo", card: null }],
    loading: false,
    cheer,
  }));
  jest.useFakeTimers({ now: new Date(2026, 11, 2, 10), doNotFake: ["nextTick", "setImmediate"] });
});
afterEach(() => jest.useRealTimers());

describe("Friends' shared months on the Week page", () => {
  test("a friend's shared card shows once; See it opens her card with a cheer", async () => {
    await renderScreen(<FriendsSharedLine />);
    expect(await screen.findByText("Ana shared November")).toBeTruthy(); // Bo shared no card: not shown
    fireEvent.press(screen.getByText("See it"));
    expect(await screen.findByText("Ana’s November")).toBeTruthy();
    expect(screen.getByText("40%")).toBeTruthy();
    expect(screen.getByText("“Lovely month”")).toBeTruthy();
    fireEvent.press(screen.getByText(/Cheer/));
    expect(cheer).toHaveBeenCalledWith("k1");
    await waitFor(() => expect(screen.queryByText("Ana shared November")).toBeNull());
    expect(await AsyncStorage.getItem("fp.sharedSeen.k1")).toBe("1");
  });
});
