import { screen } from "@testing-library/react-native";
import { CirclesSection } from "@/components/circles";
import { renderScreen } from "./test-utils";

jest.mock("@/data/circles", () => ({
  circlesAvailable: true,
  inviteUrl: (t: string) => t,
  useMateWishlist: () => ({ items: [], loading: false }),
  useCircles: () => ({
    circles: [
      { id: "f1", name: "Family", is_owner: true, is_family: true, invite_token: null, members: [{ user_id: "me", name: "Val", is_me: true, is_owner: true }] },
      { id: "c2", name: "Book club", is_owner: true, is_family: false, invite_token: null, members: [{ user_id: "me", name: "Val", is_me: true, is_owner: true }] },
    ],
    mates: [], create: jest.fn(), rename: jest.fn(), remove: jest.fn(), leave: jest.fn(), removeMember: jest.fn(), resetInvite: jest.fn(),
  }),
}));

test("Presents lists the family circle, labelled, and managed in Settings (no delete there)", async () => {
  await renderScreen(<CirclesSection />);
  expect(screen.getByText("Family · edit in Settings ›")).toBeTruthy();
  // Only the other circle can be deleted from Presents.
  expect(screen.getAllByLabelText("Delete circle")).toHaveLength(1);
});
