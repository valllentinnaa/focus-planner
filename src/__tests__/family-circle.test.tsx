import { fireEvent, screen } from "@testing-library/react-native";
import { FamilyCircleSettings } from "@/components/family-circle";
import { useFamily } from "@/data/family";
import { splitMenu } from "@/lib/menu";
import { renderScreen } from "./test-utils";

jest.mock("@/data/family", () => ({
  familyAvailable: true,
  familyErrorText: (e: unknown) => String(e),
  useFamily: jest.fn(),
}));
jest.mock("@/components/share-profile", () => ({ ShareProfileSection: () => null }));

const create = jest.fn().mockResolvedValue("f1");
const add = jest.fn().mockResolvedValue(true);
const remove = jest.fn().mockResolvedValue(true);
const hook = (over: object) => ({ family: null, candidates: [], loading: false, error: null, create, add, remove, busy: false, ...over });
const family = (isOwner: boolean) => ({
  id: "f1",
  name: "Family",
  is_owner: isOwner,
  members: [
    { user_id: "me", name: "Val", is_me: true, is_owner: isOwner },
    { user_id: "ana", name: "Ana", is_me: false, is_owner: !isOwner },
  ],
});

beforeEach(() => jest.clearAllMocks());

describe("Family is off until you turn it on", () => {
  it("is not in the menu by default", () => {
    const { primary, more } = splitMenu({ menuPages: ["quarter", "family"], showFood: true, showPresents: true }, false);
    expect([...primary, ...more].map((p) => p.key)).not.toContain("family");
  });
});

describe("Settings → Family", () => {
  it("with no family yet: lists your friends to pick from, and makes the family circle", async () => {
    (useFamily as jest.Mock).mockReturnValue(hook({ candidates: [{ user_id: "ana", name: "Ana", in_a_family: false }, { user_id: "bo", name: "Bo", in_a_family: false }] }));
    await renderScreen(<FamilyCircleSettings ownerName="Val" />);
    expect(screen.getByText(/see it in Presents too/)).toBeTruthy();
    await fireEvent.press(screen.getByText("Ana"));
    await fireEvent.press(screen.getByText("Bo"));
    await fireEvent.press(screen.getByText("Make our family"));
    expect(create).toHaveBeenCalledWith(["ana", "bo"]);
  });

  it("can't pick someone who's already in another family", async () => {
    (useFamily as jest.Mock).mockReturnValue(hook({ candidates: [{ user_id: "bo", name: "Bo", in_a_family: true }] }));
    await renderScreen(<FamilyCircleSettings ownerName="Val" />);
    await fireEvent.press(screen.getByText("Bo"));
    await fireEvent.press(screen.getByText("Make our family"));
    expect(create).not.toHaveBeenCalled();
  });

  it("the owner adds friends and takes people out", async () => {
    (useFamily as jest.Mock).mockReturnValue(hook({ family: family(true), candidates: [{ user_id: "mira", name: "Mira", in_a_family: false }] }));
    await renderScreen(<FamilyCircleSettings ownerName="Val" />);
    await fireEvent.press(screen.getByLabelText("Add Mira to the family"));
    expect(add).toHaveBeenCalledWith("mira");
    await fireEvent.press(screen.getByLabelText("Take Ana out of the family"));
    expect(remove).toHaveBeenCalledWith("ana");
  });

  it("others can add but not take people out; leaving asks first", async () => {
    (useFamily as jest.Mock).mockReturnValue(hook({ family: family(false) }));
    await renderScreen(<FamilyCircleSettings ownerName="Val" />);
    expect(screen.queryByLabelText("Take Ana out of the family")).toBeNull();
    await fireEvent.press(screen.getByText("Leave family"));
    expect(remove).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText("Leave"));
    expect(remove).toHaveBeenCalledWith("me");
  });
});

