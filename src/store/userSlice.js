import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  id: null,
  name: null,
  email: null,
  role: null,
  employeeId: null,
  locationId: null,
  locationHrmsId: null,
  locationName: null,
  corporateAccess: false,
  privileges: {},
  /** Profile menu: { Admin: ["Manage users", ...], Recruitment: [...], ... } */
  accessDetails: {},
  isAuthenticated: false,
};

const userSlice = createSlice({
  name: "user",
  initialState,
  reducers: {
    setUser: (state, action) => {
      const {
        id, name, email, role, employeeId, privileges, accessDetails,
        locationId, locationHrmsId, locationName, corporateAccess,
      } = action.payload;
      state.id = id;
      state.name = name;
      state.email = email;
      state.role = role;
      state.employeeId = employeeId || null;
      state.locationId = locationId || null;
      state.locationHrmsId = locationHrmsId || null;
      state.locationName = locationName || null;
      state.corporateAccess = Boolean(corporateAccess);
      state.privileges = privileges || {};
      state.accessDetails = accessDetails || {};
      state.isAuthenticated = true;
    },
    clearUser: () => initialState,
  },
});

export const { setUser, clearUser } = userSlice.actions;
export default userSlice.reducer;
