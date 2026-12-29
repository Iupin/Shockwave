import { Icons } from '../icons'
import { nextSortOnHeader, type Sort, type SortDir } from '../sorting'
import { OptionMenu } from './OptionMenu'

export function SortArrow({ dir }: { dir: SortDir }): JSX.Element {
  return <span className="sort-arrow">{dir === 'asc' ? <Icons.ArrowUp /> : <Icons.ArrowDown />}</span>
}

export function SortMenu<K extends string>({
  options,
  value,
  onChange
}: {
  options: { key: K; label: string }[]
  value: Sort<K>
  onChange: (next: Sort<K>) => void
}): JSX.Element {
  const label = options.find((option) => option.key === value.key)?.label
  return (
    <OptionMenu
      options={options.map((option) => ({ value: option.key, label: option.label }))}
      value={value.key}
      name={`Sort by: ${label}, ${value.dir === 'asc' ? 'ascending' : 'descending'}`}
      activeMark={<SortArrow dir={value.dir} />}
      onPick={(key) => onChange(nextSortOnHeader(value, key))}
    >
      <span className="option-label">{label}</span>
      <SortArrow dir={value.dir} />
    </OptionMenu>
  )
}
