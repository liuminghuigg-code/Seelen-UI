import { Icon } from "libs/ui/react/components/Icon";
import { ConfigProvider, Tooltip } from "antd";
import type { ComponentChildren } from "preact";
import { cloneElement, isValidElement } from "preact/compat";
import type { ReactElement } from "preact/compat";
import { useTranslation } from "react-i18next";

import cs from "./index.module.css";
import { cx } from "libs/ui/react/utils/styling";

interface Props {
  children: React.ReactNode;
}

export const SettingsGroup = ({ children }: Props) => {
  return (
    <div className={cs.group}>
      <div className={cs.content}>{children}</div>
    </div>
  );
};

interface SubGroupProps {
  children: React.ReactNode;
  label: React.ReactNode;
  disabled?: boolean;
}

export const SettingsSubGroup = ({ children, label, disabled }: SubGroupProps) => {
  return (
    <div className={cs.subgroup}>
      <div className={cs.subtitle}>{label}</div>
      <ConfigProvider componentDisabled={disabled}>
        <div className={cs.content}>{children}</div>
      </ConfigProvider>
    </div>
  );
};

type OptionProps = {
  label?: ComponentChildren;
  /** Short explanation shown in the help bubble of the setting. */
  tip?: ComponentChildren;
  description?: ComponentChildren;
  action?: ComponentChildren;
  children?: ComponentChildren;
  disabled?: boolean;
};

/**
 * Question mark shown next to a setting label, it explains what the setting does.
 *
 * Rendered as a real button so it is reachable with the keyboard and by screen readers,
 * while still working as a plain hover target for the tooltip.
 */
const SettingHelp = ({ text }: { text: ComponentChildren }) => {
  const { t } = useTranslation();

  return (
    <Tooltip title={text} placement="topLeft">
      <button
        type="button"
        className={cs.help}
        aria-label={t("about_setting")}
        // the bubble is informational: clicking the icon must not toggle nor submit anything
        onClick={(e) => e.preventDefault()}
      >
        <Icon iconName="TbHelpCircle" />
      </button>
    </Tooltip>
  );
};

/**
 * Appends the help icon to the title of a free-form setting row.
 *
 * Rows written with children place the title as their first node (usually a `<div>` or
 * `<span>`), and the row itself is a grid of two columns: wrapping the whole title in a new
 * element would move the value input into the wrong column. The title is therefore cloned
 * with the icon as its last child.
 */
function withHelpOnFirstChild(children: ComponentChildren, help: ComponentChildren) {
  const nodes = (Array.isArray(children) ? children : [children]).filter(
    (node) => node !== null && node !== undefined && node !== false,
  );

  if (nodes.length === 0) {
    return children;
  }

  const [title, ...rest] = nodes;
  const isElement = isValidElement(title);

  const titleWithHelp = isElement
    ? cloneElement(title as ReactElement, {}, [
      ...((title as ReactElement).props?.children
        ? ([] as unknown[]).concat((title as ReactElement).props.children)
        : []),
      <SettingHelp key="__help" text={help} />,
    ])
    : (
      <span className={cs.labelWithHelp}>
        {title}
        <SettingHelp text={help} />
      </span>
    );

  return [titleWithHelp, ...rest];
}

export const SettingsOption = (props: OptionProps) => {
  // `tip` is the dedicated help text, `description` is the always-visible line below the label.
  // Either one is enough to explain the setting, so both feed the help bubble.
  const help = props.tip ?? props.description;

  return (
    <div className={cx(cs.setting, { [cs.disabled!]: props.disabled })}>
      {props.children
        ? (
          // Free-form layout used by the per-app screens: the first child is the title, so the
          // help icon is appended to it instead of introducing a new wrapper that would break
          // the grid used by those rows.
          help ? <>{withHelpOnFirstChild(props.children, help)}</> : props.children
        )
        : (
          <>
            <div className={cs.info}>
              <div className={cs.label}>
                {props.label}
                {help && <SettingHelp text={help} />}
              </div>
              {props.description && <div className={cs.description}>{props.description}</div>}
            </div>
            <div className={cs.action}>{props.action}</div>
          </>
        )}
    </div>
  );
};
