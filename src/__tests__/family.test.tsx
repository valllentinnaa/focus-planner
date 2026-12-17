import { fireEvent, screen } from "@testing-library/react-native";
import FamilyScreen from "@/app/(app)/family";
import { useFamily, useFamilyTasks } from "@/data/family";
import { renderScreen } from "./test-utils";

jest.mock("@/data/family", () => ({
  familyAvailable: true,
  familyErrorText: (e: unknown) => String(e),
  useFamily: jest.fn(),
  useFamilyTasks: jest.fn(),
}));
jest.mock("@/data/profile", () => ({ useSettings: () => ({ settings: { ownerName: "Val" } }) }));
jest.mock("@/components/share-profile", () => ({ ShareProfileSection: () => null }));
jest.mock("@/components/family-shopping", () => ({ FamilyShopping: () => null }));
jest.mock("@/data/ideas", () => ({ useIdeas: () => ({ ideas: [], add: jest.fn(), update: jest.fn(), remove: jest.fn(), toFamily: jest.fn() }) }));

const create = jest.fn().mockResolvedValue("f1");
const update = jest.fn();
const add = jest.fn();
const family = {
  id: "f1",
  name: "Family",
  is_owner: true,
  members: [
    { user_id: "me", name: "Val", is_me: true, is_owner: true },
    { user_id: "ana", name: "Ana", is_me: false, is_owner: false },
  ],
};
const famHook = (over: object) => ({ family: null, candidates: [], loading: false, error: null, create, add: jest.fn(), remove: jest.fn(), busy: false, ...over });
const task = (over: object) => ({
  id: "t1", family_id: "f1", text: "Buy milk", done: false, assignee_id: null, due_date: null, week_start: null, position: 0,
  created_by: "me", created_at: "", updated_at: "", ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  (useFamilyTasks as jest.Mock).mockReturnValue({ tasks: [], loading: false, error: null, add, update, remove: jest.fn() });
});

describe("Family", () => {
  test("make a family from your connections (someone in another family can't be picked)", async () => {
    (useFamily as jest.Mock).mockReturnValue(famHook({ candidates: [{ user_id: "ana", name: "Ana", in_a_family: false }, { user_id: "bo", name: "Bo", in_a_family: true }] }));
    await renderScreen(<FamilyScreen />);
    expect(screen.getByText("already in a family")).toBeTruthy();
    await fireEvent.press(screen.getByText("Ana"));
    await fireEvent.press(screen.getByText("Make our family"));
    expect(create).toHaveBeenCalledWith(["ana"]);
  });

  test("no connections yet: explains how to connect first", async () => {
    (useFamily as jest.Mock).mockReturnValue(famHook({}));
    await renderScreen(<FamilyScreen />);
    expect(screen.getByText(/Connect first/)).toBeTruthy();
  });

  test("add a to-do, assign it, give it a day", async () => {
    (useFamily as jest.Mock).mockReturnValue(famHook({ family }));
    (useFamilyTasks as jest.Mock).mockReturnValue({ tasks: [task({})], loading: false, error: null, add, update, remove: jest.fn() });
    await renderScreen(<FamilyScreen />);

    await fireEvent.changeText(screen.getByPlaceholderText("Add a family to-do…"), "Call the plumber");
    await fireEvent(screen.getByPlaceholderText("Add a family to-do…"), "submitEditing");
    expect(add).toHaveBeenCalledWith("Call the plumber");

    await fireEvent.press(screen.getByLabelText("Who"));
    // The last "Ana" on screen is the picker chip (the first is the members strip).
    const anas = screen.getAllByText("Ana");
    await fireEvent.press(anas[anas.length - 1]!);
    expect(update).toHaveBeenCalledWith("t1", { assignee_id: "ana" });

    await fireEvent.press(screen.getByLabelText("Which day"));
    await fireEvent.press(screen.getByText("Today"));
    expect(update).toHaveBeenCalledWith("t1", { due_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
  });

  test("shows whose week an item is in", async () => {
    (useFamily as jest.Mock).mockReturnValue(famHook({ family }));
    (useFamilyTasks as jest.Mock).mockReturnValue({
      tasks: [task({ assignee_id: "ana", due_date: "2026-12-18", week_start: "2026-12-14" })],
      loading: false, error: null, add, update, remove: jest.fn(),
    });
    await renderScreen(<FamilyScreen />);
    expect(screen.getByText("In Ana’s week")).toBeTruthy();
  });
});

test("the Family ideas box sits at the bottom", async () => {
  (useFamily as jest.Mock).mockReturnValue(famHook({ family }));
  await renderScreen(<FamilyScreen />);
  expect(screen.getByText("Family ideas")).toBeTruthy();
});
