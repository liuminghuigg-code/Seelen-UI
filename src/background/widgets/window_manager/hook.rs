use seelen_core::{
    resource::WidgetId,
    state::WmDragBehavior,
    system_state::{WindowHandle, ZOrder},
};

use crate::{
    error::{Result, ResultLogExt},
    platform::{hook::WindowEvent, window::Window},
    state::FULL_STATE,
    virtual_desktops::{MINIMIZED_BY_WORKSPACES, VdManager, VirtualDesktopEvent},
    widgets::{
        manager::WIDGET_MANAGER,
        window_manager::state_v2::{MINIMIZED_BY_STACK, TwmState, TwmStateEvent, WM_STATE},
    },
};

use super::{WindowManagerV2, cli::Axis};

impl WindowManagerV2 {
    fn system_move_size_end(window: &Window) -> Result<()> {
        let mut state = WM_STATE.lock();
        if !state.is_tiled(window) {
            return Ok(());
        }

        let initial_rect = window.get_rect_before_dragging()?;
        let end_rect = window.inner_rect()?;

        let initial_width = (initial_rect.right - initial_rect.left) as f32;
        let initial_height = (initial_rect.bottom - initial_rect.top) as f32;
        let new_width = (end_rect.right - end_rect.left) as f32;
        let new_height = (end_rect.bottom - end_rect.top) as f32;

        // not resized — only dragged/moved
        if initial_width == new_width && initial_height == new_height {
            let moved = initial_rect.left != end_rect.left || initial_rect.top != end_rect.top;
            let drag_behavior = FULL_STATE.load().settings.by_widget.wm.drag_behavior;
            if drag_behavior == WmDragBehavior::Swap {
                let current_rect = window.inner_rect()?;
                let Some((workspace_id, _)) = state.get_tree_for_window_mut(window) else {
                    return Ok(());
                };
                if let Some(face_id) =
                    state.get_nearest_tiled_window_to_rect(&current_rect, &workspace_id)
                {
                    let face = Window::from(face_id);
                    if &face != window && current_rect.intersection(&face.inner_rect()?).is_some() {
                        state.swap_tiled_windows(window, &face, &workspace_id)?;
                    }
                }
            }

            // A lone tiled window has nothing to swap or sort with, so the drag would be undone
            // by the next re-tiling. Let it leave the layout and stay where it was dropped, the
            // same way a Windows window is dragged out of a maximized state.
            if moved && state.tiled_windows_count(window) <= 1 {
                Self::detach_to_floating(&mut state, window)?;
            }
            return Ok(());
        }

        let width_axis = if end_rect.left == initial_rect.left {
            Axis::Right
        } else {
            Axis::Left
        };
        let height_axis = if end_rect.top == initial_rect.top {
            Axis::Bottom
        } else {
            Axis::Top
        };

        let resizes_width = initial_width != new_width;
        let resizes_height = initial_height != new_height;

        // Dragging a window to the screen top edge maximizes it: the OS reports a size change, but
        // the window was not resized into a smaller shape. Leave those to the layout, otherwise a
        // maximize would silently turn the window into a floating one.
        const MAXIMIZE_TOLERANCE: i32 = 2;
        if let Ok(monitor_rect) = window.monitor().rect() {
            let is_maximized = end_rect.left <= monitor_rect.left + MAXIMIZE_TOLERANCE
                && end_rect.top <= monitor_rect.top + MAXIMIZE_TOLERANCE
                && end_rect.right >= monitor_rect.right - MAXIMIZE_TOLERANCE
                && end_rect.bottom >= monitor_rect.bottom - MAXIMIZE_TOLERANCE;
            if is_maximized {
                return Ok(());
            }
        }

        // The layout can only absorb a resize by trading space with a sibling. A window alone on
        // the axis, or an outer edge with no neighbour on the dragged side, has nothing to trade
        // with; the OS has already resized it under the cursor, so detaching it keeps that size
        // instead of snapping it back. This is what makes a tiled window resizable like a normal
        // Windows window when it fills the workspace.
        if (resizes_width && !state.can_resize(window, width_axis))
            || (resizes_height && !state.can_resize(window, height_axis))
        {
            Self::detach_to_floating(&mut state, window)?;
            return Ok(());
        }

        if resizes_width {
            let percentage_diff = (new_width - initial_width) / initial_width * 100.0;
            if !state.update_size(window, width_axis, percentage_diff, true)? {
                // The layout could not absorb the change after all, so the window keeps the size
                // the OS gave it and floats from now on.
                Self::detach_to_floating(&mut state, window)?;
                return Ok(());
            }
            log::trace!("window width changed by: {percentage_diff}%");
        }

        if resizes_height {
            let percentage_diff = (new_height - initial_height) / initial_height * 100.0;
            if !state.update_size(window, height_axis, percentage_diff, true)? {
                Self::detach_to_floating(&mut state, window)?;
                return Ok(());
            }
            log::trace!("window height changed by: {percentage_diff}%");
        }
        Ok(())
    }

    /// Detaches a tiled window from the layout, keeping the rect the OS gave it.
    ///
    /// Used when the user drags a resize edge the layout cannot honor: the window keeps the size
    /// it was resized to and floats from then on, so it can be moved and resized freely like a
    /// regular Windows window. Nothing else changes position, the siblings are re-tiled.
    fn detach_to_floating(state: &mut TwmState, window: &Window) -> Result<()> {
        let Some(workspace_id) = state
            .state
            .workspaces
            .iter()
            .find(|(_, tree)| tree.contains(window.handle()))
            .map(|(id, _)| id.clone())
        else {
            return Ok(());
        };

        state.remove(window);
        state.add_to_floating(window, &workspace_id);
        TwmState::send(TwmStateEvent::Changed);
        Ok(())
    }

    fn synthetic_foreground_location_change(window: &Window) -> Result<()> {
        let drag_behavior = FULL_STATE.load().settings.by_widget.wm.drag_behavior;
        if drag_behavior != WmDragBehavior::Sort || !window.is_dragging() {
            return Ok(());
        }

        let mut state = WM_STATE.lock();
        if !state.is_tiled(window) {
            return Ok(());
        }

        let current_rect = window.inner_rect()?;
        let Some((workspace_id, _)) = state.get_tree_for_window_mut(window) else {
            return Ok(());
        };
        if let Some(face_id) = state.get_nearest_tiled_window_to_rect(&current_rect, &workspace_id)
        {
            let face = Window::from(face_id);
            if &face != window && current_rect.intersection(&face.inner_rect()?).is_some() {
                state.swap_tiled_windows(window, &face, &workspace_id)?;
            }
        }

        Ok(())
    }

    /// Moves the visible tiled windows of the workspace just below the focused one,
    /// and then the overlay webviews to the top so they are drawn above the layout.
    fn bring_layout_to_front(focused: &Window, tiled: &[WindowHandle]) {
        for &hwnd in tiled {
            if hwnd != focused.handle() {
                Window::from(hwnd).place_below(focused).log_error();
            }
        }

        let mut overlays = Vec::new();
        WIDGET_MANAGER
            .deployments
            .get(&WidgetId::known_wm(), |deploy| {
                deploy.pods.for_each(|(_, pod)| {
                    if let Some(hwnd) = pod.hwnd() {
                        overlays.push(hwnd);
                    }
                });
            });

        for hwnd in overlays {
            Window::from(hwnd).set_z_order(ZOrder::Top).log_error();
        }
    }

    pub fn process_window_event(event: WindowEvent, window: Window) -> Result<()> {
        // the state keeps tracking the windows while the widget is disabled,
        // but they should not be moved or reordered.
        let enabled = FULL_STATE.load().is_widget_enabled(&WidgetId::known_wm());
        match event {
            WindowEvent::Foregrounded if enabled => {
                let mut state = WM_STATE.lock();
                if state.pending_reservation.is_some() {
                    state.cancel_reservation();
                }

                if !state.is_managed(&window) {
                    return Ok(());
                }

                let tiled = if state.is_tiled(&window) {
                    state
                        .get_tree_for_window_mut(&window)
                        .map(|(_, tree)| {
                            tree.iter()
                                .filter_map(|n| n.active_window.map(|w| w.handle))
                                .collect()
                        })
                        .unwrap_or_default()
                } else {
                    Vec::new()
                };
                drop(state);

                Self::bring_layout_to_front(&window, &tiled);
            }
            WindowEvent::ForegroundRectChanged if enabled => {
                Self::synthetic_foreground_location_change(&window)?;
            }
            WindowEvent::MoveSizeEnded if enabled => {
                Self::system_move_size_end(&window)?;
                Self::force_retiling()?;
            }
            WindowEvent::Minimized => {
                if MINIMIZED_BY_WORKSPACES.contains_sync(&window.handle()) {
                    return Ok(());
                }

                if MINIMIZED_BY_STACK.contains_sync(&window.handle()) {
                    return Ok(());
                }

                if WM_STATE.lock().is_managed(&window) {
                    WM_STATE.lock().remove(&window);
                    TwmState::send(TwmStateEvent::Changed);
                }
            }
            _ => {}
        };
        Ok(())
    }

    pub fn process_vd_event(event: VirtualDesktopEvent) -> Result<()> {
        let mut state = WM_STATE.lock();
        match event {
            VirtualDesktopEvent::DesktopChanged { .. } => {
                state.cancel_reservation();
                TwmState::send(TwmStateEvent::Changed);
            }
            VirtualDesktopEvent::WindowAdded { window, desktop } => {
                let window = &Window::from(window);
                if !state.is_managed(window) && Self::should_be_managed(window) {
                    state.add_to_layout(window, &desktop);
                    TwmState::send(TwmStateEvent::Changed);
                }
            }
            VirtualDesktopEvent::WindowMoved { window, desktop } => {
                let window = &Window::from(window);
                if state.is_managed(window) {
                    state.remove(window);
                    state.add_to_layout(window, &desktop);
                    TwmState::send(TwmStateEvent::Changed);
                }
            }
            VirtualDesktopEvent::DesktopDestroyed(workspace_id) => {
                // its windows were already moved out via WindowMoved events
                state.remove_workspace(&workspace_id);
                TwmState::send(TwmStateEvent::Changed);
            }
            VirtualDesktopEvent::WindowRemoved { window } => {
                let window = &Window::from(window);
                if state.is_managed(window) {
                    state.remove(window);
                    TwmState::send(TwmStateEvent::Changed);
                }
            }
            VirtualDesktopEvent::WindowUnminimizedByUser { window } => {
                let window = &Window::from(window);
                if state.is_managed(window) {
                    state.set_stack_active_window(window)?;
                } else if Self::should_be_managed(window) {
                    let desktop = VdManager::instance().workspace_of(window)?;
                    state.add_to_layout(window, &desktop);
                    TwmState::send(TwmStateEvent::Changed);
                }
            }
            _ => {}
        }
        Ok(())
    }
}
