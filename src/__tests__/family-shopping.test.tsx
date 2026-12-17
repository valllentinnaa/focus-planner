import { fireEvent, screen } from "@testing-library/react-native";
import { FamilyShopping } from "@/components/family-shopping";
import { useFoodItems } from "@/data/food";
import { useShoppingShares } from "@/data/shopping-share";
import { renderScreen } from "./test-utils";

jest.mock("@/data/food", () => ({ useFoodItems: jest.fn() }));
jest.mock("@/data/shopping-share", () => ({ shoppingSharingAvailable: true, useShoppingShares: jest.fn(), useFriendShopping: () => ({ items: [], add: jest.fn(), setDone: jest.fn(), remove: jest.fn() }) }));

const add = jest.fn();
const update = jest.fn();
const setShared = jest.fn();
const members = [
  { user_id: "me", name: "Val", is_me: true, is_owner: true },
  { user_id: "ana", name: "Ana", is_me: false, is_owner: false },
];
const item = (id: string, text: string, over: object = {}) => ({ id, text, list: "shopping", done: false, position: 0, week_start: "x", ...over });

beforeEach(() => {
  jest.clearAllMocks();
  (useFoodItems as jest.Mock).mockReturnValue({ items: [item("1", "Milk"), item("2", "Rice", { list: "cooking" })], add, update, remove: jest.fn() });
  (useShoppingShares as jest.Mock).mockReturnValue({ sharingWith: new Set(), sharedWithMe: [], setShared, leave: jest.fn() });
});

test("shows this week's shopping list (the same one as on Food), not cooking", async () => {
  await renderScreen(<FamilyShopping members={members} />);
  expect(screen.getByDisplayValue("Milk")).toBeTruthy();
  expect(screen.queryByDisplayValue("Rice")).toBeNull();
  await fireEvent.changeText(screen.getByLabelText("Add a shopping item"), "Eggs");
  await fireEvent(screen.getByLabelText("Add a shopping item"), "submitEditing");
  expect(add).toHaveBeenCalledWith(expect.objectContaining({ list: "shopping", text: "Eggs" }));
});

test("one tap shares my list with the whole family", async () => {
  await renderScreen(<FamilyShopping members={members} />);
  await fireEvent.press(screen.getByText("Share my list with the family"));
  expect(setShared).toHaveBeenCalledWith("ana", true);
});

test("once shared, it says so", async () => {
  (useShoppingShares as jest.Mock).mockReturnValue({ sharingWith: new Set(["ana"]), sharedWithMe: [], setShared, leave: jest.fn() });
  await renderScreen(<FamilyShopping members={members} />);
  expect(screen.getByText(/same list on the Food page/)).toBeTruthy();
});
