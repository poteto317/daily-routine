type Props = {
  title: string;
  description: string;
  addButton: string;
  showForm: boolean;
  onOpenForm: () => void;
  tone: "blue" | "teal";
};
export const ManagementHeader = ({
  title,
  description,
  addButton,
  showForm,
  onOpenForm,
  tone,
}: Props) => (
  <>
    <div className="flex items-center justify-between gap-3 mb-2">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-black">
        {title}
      </h1>
      {!showForm && (
        <button
          type="button"
          onClick={onOpenForm}
          className={`text-sm ${tone === "blue" ? "bg-blue-600 hover:bg-blue-700" : "bg-teal-500 hover:bg-teal-600"} text-white px-3 py-1.5 rounded-lg font-medium transition-colors`}
        >
          {addButton}
        </button>
      )}
    </div>

    <p className="text-sm text-gray-500 dark:text-gray-600 mb-6">
      {description}
    </p>
  </>
);
