/** What is being made right now, and may still be taken back: true from the press until it is let go of */
let making = false;
export const building = () => making;
export const setBuilding = (on: boolean) => void (making = on);
