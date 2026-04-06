import { Routes, Route, Navigate } from "react-router-dom";

// Legacy layout & pages
import Layout from "./components/Layout";
import Protected from "./components/Protected";

import Home from "./pages/Home";
import Login from "./pages/auth/Login";
import Signup from "./pages/auth/Signup";

import ItemsList from "./pages/items/ItemsList";
import ItemDetails from "./pages/items/ItemDetails";
import NewItem from "./pages/items/NewItem";
import MyItems from "./pages/items/MyItems";
import EditItem from "./pages/items/EditItem";

import Messages from "./pages/messages/Messages";
import Profile from "./pages/profile/Profile";
import Favorites from "./pages/favorites/Favorites";
import Notifications from "./pages/notifications/Notifications";
import Reviews from "./pages/reviews/Reviews";
import Settings from "./pages/settings/Settings";
import Forbidden from "./pages/Forbidden";

import SignPublicPage from "./pages/sign/SignPublicPage";
import UserPublicProfile from "./pages/users/UserPublicProfile";

export function LegacyRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        {/* Public */}
        <Route index element={<Home />} />
        <Route path="items" element={<ItemsList />} />
        <Route path="items/:id" element={<ItemDetails />} />
        <Route path="users/:id" element={<UserPublicProfile />} />
        <Route path="login" element={<Login />} />
        <Route path="signup" element={<Signup />} />
        <Route path="sign/public/:token" element={<SignPublicPage />} />

        {/* Auth-only */}
        <Route
          path="messages"
          element={
            <Protected>
              <Messages />
            </Protected>
          }
        />
        <Route
          path="profile"
          element={
            <Protected>
              <Profile />
            </Protected>
          }
        />
        <Route
          path="favorites"
          element={
            <Protected>
              <Favorites />
            </Protected>
          }
        />
        <Route
          path="notifications"
          element={
            <Protected>
              <Notifications />
            </Protected>
          }
        />
        <Route
          path="reviews"
          element={
            <Protected>
              <Reviews />
            </Protected>
          }
        />
        <Route
          path="settings"
          element={
            <Protected>
              <Settings />
            </Protected>
          }
        />

        {/* Items management */}
        <Route
          path="new"
          element={
            <Protected>
              <NewItem />
            </Protected>
          }
        />
        <Route
          path="my/items/new"
          element={
            <Protected>
              <NewItem />
            </Protected>
          }
        />
        <Route
          path="my/items"
          element={
            <Protected>
              <MyItems />
            </Protected>
          }
        />
        <Route
          path="my/items/:id/edit"
          element={
            <Protected>
              <EditItem />
            </Protected>
          }
        />

        {/* Deals → messages */}
        <Route path="deals" element={<Navigate to="/messages" replace />} />
        <Route path="deals/:id" element={<Navigate to="/messages" replace />} />

        {/* Errors */}
        <Route path="403" element={<Forbidden />} />
      </Route>
    </Routes>
  );
}