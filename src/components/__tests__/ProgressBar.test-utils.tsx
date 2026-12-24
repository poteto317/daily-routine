import type { ComponentProps } from "react";
import { render } from "@testing-library/react";
import ProgressBar from "../ProgressBar";

export const renderProgressBar = (
  props: ComponentProps<typeof ProgressBar>,
) => {
  return render(<ProgressBar {...props} />);
};
