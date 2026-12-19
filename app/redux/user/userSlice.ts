import { USER_ID } from "@/utils/keys"
import { loadString } from "@/utils/storage"
import { createSlice } from "@reduxjs/toolkit"
import type { PayloadAction } from "@reduxjs/toolkit"

// Define a type for the slice state
export interface UserState {
  isLoggedIn: boolean
}

// Define the initial state using that type
const initialState: UserState = {
  isLoggedIn: !!loadString(USER_ID),
}

export const userSlice = createSlice({
  name: "user",
  // `createSlice` will infer the state type from the `initialState` argument
  initialState,
  reducers: {
    // Use the PayloadAction type to declare the contents of `action.payload`
    setIsLoggedIn: (state, action: PayloadAction<boolean>) => {
      state.isLoggedIn = action.payload
    },
  },
})

// Action creators are generated for each case reducer function
export const { setIsLoggedIn } = userSlice.actions

export default userSlice.reducer
