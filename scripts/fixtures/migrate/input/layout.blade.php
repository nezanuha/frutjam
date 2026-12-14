<div @class(['alert', 'alert-rounded' => $pill, 'surface-1'])>
  <span class="badge {{ $pill ? 'badge-rounded' : '' }}">{{ $label }}</span>
  <div class="sidebar-item <?php echo $active ? 'sidebar-item-active' : ''; ?>"></div>
</div>
