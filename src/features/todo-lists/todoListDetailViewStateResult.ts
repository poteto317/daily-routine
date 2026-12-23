type DetailComputedState = ReturnType<
  typeof import("./useTodoListDetailComputedState").useTodoListDetailComputedState
>;
type DetailEditingState = ReturnType<
  typeof import("./useTodoListDetailEditingState").useTodoListDetailEditingState
>;

type CreateTodoListDetailViewStateResultArgs = {
  detailComputed: DetailComputedState;
  detailEditing: DetailEditingState;
};

export const createTodoListDetailViewStateResult = ({
  detailComputed,
  detailEditing,
}: CreateTodoListDetailViewStateResultArgs) => ({
  ...detailComputed,
  ...detailEditing,
});
