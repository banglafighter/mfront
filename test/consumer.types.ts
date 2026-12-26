import { createElement, useState, StringUtil, ObjectUtil, MFrontException } from "mfront"
import type { ScalarValue, UINode, UIComponent, UIComponentProps, UIElement, UIElementType } from "mfront"
import type { ChangeEvent, RefObject, CSSProperties, SVGProps, ReactNode, ReactElement, ComponentProps, ComponentType, ElementType } from "mfront"

type FieldProps = { label: UINode; value: ScalarValue; style?: CSSProperties }
type Label = UIComponentProps<"label">
type Input = ComponentProps<"input">
type Icon = ComponentType<SVGProps<SVGSVGElement>>
type Content = ReactNode | ReactElement
type Tag = ElementType | UIElementType

const Field: UIComponent<FieldProps> = (props: FieldProps): UIElement => {
    const [value, setValue] = useState(String(props.value))
    const onChange = (event: ChangeEvent<HTMLInputElement>) => setValue(event.target.value)
    return createElement("input", { value, onChange, style: props.style })
}
