import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import Welcome from "@/app/welcome";
import { renderScreen } from "./test-utils";

const mockFinish = jest.fn();
const mockConnect = jest.fn();
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock("@/data/profile", () => ({ useFinishOnboarding: () => mockFinish }));
jest.mock("@/data/calendar", () => ({ calendarAvailable: true, useCalendarOps: () => ({ connect: mockConnect }) }));
jest.mock("@/data/circles", () => ({ circlesAvailable: false }));
jest.mock("@/data/connections", () => ({ useProfileLink: jest.fn(), profileUrl: jest.fn(), sharingErrorText: jest.fn() }));
jest.mock("@/components/share-profile", () => ({ shareInvite: jest.fn() }));
const mockTheme = jest.fn();
jest.mock("@/theme/theme", () => ({ ...jest.requireActual("@/theme/theme"), setThemePref: (t: string) => mockTheme(t) }));

const press = (t: string) => fireEvent.press(screen.getByText(t));

beforeEach(() => {
  jest.clearAllMocks();
  mockFinish.mockResolvedValue(undefined);
  mockConnect.mockResolvedValue(undefined);
});

describe("All about you", () => {
  test("saying no to everything leaves the extras off and never asks for colours", async () => {
    await renderScreen(<Welcome />);
    await press("Not now"); // food
    await press("Not now"); // presents
    await press("Not now"); // travel
    await press("Skip"); // name
    await press("Prefer not to say"); // gender
    expect(mockTheme).toHaveBeenCalledWith("light");
    await press("Not now"); // habits
    await press("No, show me everything");
    expect(screen.queryByText("Pick your colours.")).toBeNull();
    await press("Just tasks and calendar");
    await press("Just me for now");
    await press("Not now"); // calendar
    await press("Start planning");
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"));
    expect(mockFinish.mock.calls[0][0]).toMatchObject({ food: false, presents: false, travel: false, habits: [], calm: false, shareShopping: false, shareFamily: false, daily: [] });
  });

  test("calm, habits and a shared list; answers are saved before going to Google", async () => {
    await renderScreen(<Welcome />);
    await press("Yes, please");
    await press("Yes, I do");
    await press("Yes, I do"); // travel
    await fireEvent.changeText(screen.getByPlaceholderText("Your name"), "Val");
    await press("That's me");
    await press("Man");
    expect(mockTheme).toHaveBeenCalledWith("dark");
    await press("Read");
    await fireEvent.changeText(screen.getByLabelText("Your own habit"), "Piano");
    await press("Track 2 habits");
    await press("Yes, keep it calm");
    await press("Looks good");
    // Calm: only gratitude is pre-ticked; add the diary.
    await press("Diary");
    await press("Continue");
    await press("Family to-dos");
    await press("Continue");
    await press("Connect Google");
    await waitFor(() => expect(mockConnect).toHaveBeenCalledWith(undefined));
    expect(mockFinish.mock.calls[0][0]).toMatchObject({ food: true, presents: true, travel: true, name: "Val", gender: "man", habits: ["Read", "Piano"], calm: true, shareFamily: true, daily: ["gratitude", "notes"] });
    expect(mockFinish.mock.invocationCallOrder[0]).toBeLessThan(mockConnect.mock.invocationCallOrder[0]!);
  });

  test("Outlook / Teams connects through Microsoft", async () => {
    await renderScreen(<Welcome />);
    for (const t of ["Not now", "Not now", "Not now", "Skip", "Woman", "Not now", "No, show me everything", "Continue", "Just me for now", "Connect Outlook / Teams"]) await press(t);
    await waitFor(() => expect(mockConnect).toHaveBeenCalledWith({ provider: "microsoft" }));
  });

  test("if saving fails, it says so and doesn't leave for Google", async () => {
    mockFinish.mockRejectedValue(new Error("offline"));
    await renderScreen(<Welcome />);
    for (const t of ["Not now", "Not now", "Not now", "Skip", "Woman", "Not now", "No, show me everything", "Continue", "Just me for now", "Connect Google"]) await press(t);
    await waitFor(() => expect(screen.getByText("offline")).toBeTruthy());
    expect(mockConnect).not.toHaveBeenCalled();
  });
});
