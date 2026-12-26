import { useHomePageData } from "./useHomePageData";
import {
  createHomePageViewModel,
  type HomePageViewModel,
} from "../pages/homePageViewModel";

export const useHomePageViewModel = (): HomePageViewModel => {
  return createHomePageViewModel(useHomePageData());
};
