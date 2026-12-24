// Dropdown of areas, grouped by department. Used by sign-up and the use case form.
// departments: the result of loadDepartments(). placeholder: the text of the empty option.
// Other props (id, value, onChange, aria-*, ...) go to the <select>.
export default function AreaSelect({ departments, placeholder, ...selectProps }) {
  return (
    <select {...selectProps}>
      <option value="">{placeholder}</option>
      {departments.map((d) => (
        <optgroup key={d.id} label={d.name_en}>
          {d.areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name_en}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  )
}
