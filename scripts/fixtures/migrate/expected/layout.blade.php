<div @class(['alert', 'alert-pill' => $pill, 'surface-soft'])>
  <span class="badge {{ $pill ? 'badge-pill' : '' }}">{{ $label }}</span>
  <div class="sidebar-item <?php echo $active ? 'sidebar-active' : ''; ?>"></div>
</div>
