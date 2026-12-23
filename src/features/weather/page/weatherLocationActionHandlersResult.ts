type CreateWeatherLocationActionHandlersResultArgs = {
  clearLocationError: () => void;
  handleUseCurrentLocation: () => Promise<void>;
};

export const createWeatherLocationActionHandlersResult = ({
  clearLocationError,
  handleUseCurrentLocation,
}: CreateWeatherLocationActionHandlersResultArgs) => ({
  clearLocationError,
  handleUseCurrentLocation,
});
